import {
  CanvasTexture,
  createSystem,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
} from '@iwsdk/core';
import { hourAt } from '../environment/clock.js';
import { CLOCK } from '../environment/config.js';
import {
  azimuthDeg,
  azimuthDelta,
  formatHour,
  hourTicksBetween,
  hoursForDrag,
  pointsAtSky,
} from '../interaction/sky-drag.js';
import { environment } from '../runtime/environment.js';
import { uiState } from '../runtime/ui-state.js';
import { pulse } from './haptics.js';

/** 1日の秒数（体験の中の時計で） */
const DAY_SECONDS = 24 * CLOCK.secondsPerHour;
/** 時刻の札を、レイの先のどこに出すか（m）。手元から少し先の、少し上 */
const LABEL_DISTANCE = 0.7;
const LABEL_RISE = 0.08;
/** 時刻の札の絵の大きさ（px）と、1px を何m で描くか */
const LABEL_SIZE = { width: 256, height: 96 } as const;
const METERS_PER_PIXEL = 0.0006;
const FONT = '600 56px system-ui, "Noto Sans JP", "Hiragino Sans", sans-serif';
/** 振動の強さ（0〜1）と長さ（ミリ秒）。つかんだとき、ちょうどの時をまたいだとき、離したとき */
const HAPTIC = {
  grab: [0.6, 40],
  tick: [0.35, 12],
  release: [0.2, 20],
} as const;

/** レイ（targetRaySpace）の指す向きをワールドの向きで out に書く。レイの前は -Z */
function rayForward(ray: Object3D, out: Vector3): Vector3 {
  ray.getWorldDirection(out);
  return out.negate();
}

/** その入力のレイが、空をつかめる高さを指しているか。SelectorSystem が、パネルを開くかどうかの判断に使う */
export function isSkyGrab(source: XRInputSource, rays: Record<'left' | 'right', Object3D>, scratch: Vector3): boolean {
  if (source.handedness !== 'left' && source.handedness !== 'right') return false;
  const d = rayForward(rays[source.handedness], scratch);
  return pointsAtSky(d.x, d.y, d.z);
}

/**
 * 空をつかんで時刻を回す。レイを空に向けてトリガーを押したまま（ハンドトラッキングではつまんだまま）横に動かすと、
 * 空を回すように時刻が進む（西へ動かすと進み、東へ動かすと戻る）。太陽と月（CelestialSystem）、空の色、光、
 * 鳥と虫の声が、手の動きにすぐついてくる。ちょうどの時をまたぐたびに、コントローラーが小さく震える
 */
export class SkyGrabSystem extends createSystem({}) {
  private session: XRSession | null = null;
  private grab: { source: XRInputSource; side: 'left' | 'right' } | null = null;
  private lastAzimuth = 0;
  private readonly forward = new Vector3();
  private readonly origin = new Vector3();
  private readonly head = new Vector3();
  private label!: Mesh;
  private labelContext: CanvasRenderingContext2D | null = null;
  private labelTexture!: CanvasTexture;
  /** 札に描いている時刻（10分単位の数）。変わったときだけ描き直す */
  private labelTens = -1;
  private readonly onSelectStart = (event: XRInputSourceEvent) => this.start(event.inputSource);
  private readonly onSelectEnd = (event: XRInputSourceEvent) => {
    if (this.grab?.source === event.inputSource) this.end();
  };

  init(): void {
    const canvas = document.createElement('canvas');
    canvas.width = LABEL_SIZE.width;
    canvas.height = LABEL_SIZE.height;
    this.labelContext = canvas.getContext('2d');
    this.labelTexture = new CanvasTexture(canvas);
    this.labelTexture.colorSpace = SRGBColorSpace;
    this.label = new Mesh(
      new PlaneGeometry(LABEL_SIZE.width * METERS_PER_PIXEL, LABEL_SIZE.height * METERS_PER_PIXEL),
      new MeshBasicMaterial({ map: this.labelTexture, transparent: true, depthTest: false, depthWrite: false }),
    );
    this.label.name = 'SkyGrabClock';
    this.label.visible = false;
    this.label.renderOrder = 9_000;
    const entity = this.world.createTransformEntity(this.label, { persistent: true });
    this.cleanupFuncs.push(
      () => entity.dispose(),
      () => this.listen(null),
    );
  }

  update(): void {
    const session = this.world.session ?? null;
    if (session !== this.session) this.listen(session);
    if (this.grab == null) return;

    const ray = this.player.raySpaces[this.grab.side];
    const d = rayForward(ray, this.forward);
    const azimuth = azimuthDeg(d.x, d.z);
    const hours = hoursForDrag(azimuthDelta(this.lastAzimuth, azimuth));
    if (hours !== 0) {
      // ぶれより小さい動きは捨てずに次のフレームへ持ち越すため、動かしたときだけ基準の向きを進める
      this.lastAzimuth = azimuth;
      this.turn(hours);
    }
    this.placeLabel(ray, d);
  }

  /** XR のセッションが変わったら、select を聞き直す。セッションが終わったら、つかむのをやめる */
  private listen(session: XRSession | null): void {
    this.session?.removeEventListener('selectstart', this.onSelectStart);
    this.session?.removeEventListener('selectend', this.onSelectEnd);
    session?.addEventListener('selectstart', this.onSelectStart);
    session?.addEventListener('selectend', this.onSelectEnd);
    this.session = session;
    if (session == null) this.end();
  }

  private start(source: XRInputSource): void {
    if (this.grab != null || !isSkyGrab(source, this.player.raySpaces, this.forward)) return;
    if (source.handedness !== 'left' && source.handedness !== 'right') return;
    this.grab = { source, side: source.handedness };
    const d = this.forward;
    this.lastAzimuth = azimuthDeg(d.x, d.z);
    uiState.skyGrab = true;
    this.label.visible = true;
    this.drawLabel();
    pulse(source, ...HAPTIC.grab);
  }

  private end(): void {
    if (this.grab == null) return;
    pulse(this.grab.source, ...HAPTIC.release);
    this.grab = null;
    uiState.skyGrab = false;
    this.label.visible = false;
  }

  /** 時刻を hours（時）だけ進める（負なら戻す）。体験の経過時間を動かすので、雨の強さのゆらぎも一緒に進む */
  private turn(hours: number): void {
    const before = environment.elapsedSeconds;
    let next = before + hours * CLOCK.secondsPerHour;
    if (next < 0) next += DAY_SECONDS;
    environment.setElapsed(next);
    const fromHour = CLOCK.startHour + before / CLOCK.secondsPerHour;
    if (this.grab && hourTicksBetween(fromHour, fromHour + hours) > 0) pulse(this.grab.source, ...HAPTIC.tick);
    this.drawLabel();
  }

  /** 時刻の札を、レイの先に、頭の方へ向けて出す */
  private placeLabel(ray: Object3D, forward: Vector3): void {
    ray.getWorldPosition(this.origin);
    this.label.position.set(
      this.origin.x + forward.x * LABEL_DISTANCE,
      this.origin.y + forward.y * LABEL_DISTANCE + LABEL_RISE,
      this.origin.z + forward.z * LABEL_DISTANCE,
    );
    this.player.head.getWorldPosition(this.head);
    this.label.lookAt(this.head);
  }

  /** 時刻の札に今の時刻を描く。10分単位で表示が変わったときだけ、文字を作って描き直す */
  private drawLabel(): void {
    const hour = hourAt(environment.elapsedSeconds);
    const tens = Math.round(hour * 6) % (24 * 6);
    if (tens === this.labelTens) return;
    this.labelTens = tens;
    const text = formatHour(hour);
    uiState.skyGrabHour = text;
    const c = this.labelContext;
    if (c == null) return;
    const { width, height } = LABEL_SIZE;
    c.clearRect(0, 0, width, height);
    c.fillStyle = 'rgba(20, 24, 32, 0.72)';
    c.beginPath();
    c.roundRect(0, 0, width, height, height / 2);
    c.fill();
    c.fillStyle = '#ffffff';
    c.font = FONT;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, width / 2, height / 2 + 2);
    this.labelTexture.needsUpdate = true;
  }
}
