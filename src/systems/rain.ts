import {
  AdditiveBlending,
  BufferAttribute,
  Color,
  createSystem,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  RingGeometry,
  Vector3,
} from '@iwsdk/core';
import { breath } from '../runtime/breath.js';
import { environment, latestScene } from '../runtime/environment.js';
import { beachHeight, SEA_LEVEL, SHORE_X, STREAM, streamZ } from '../scene-assets/lib/layout.js';
import { natureWetness } from '../scene-assets/lib/nature-material.js';

/** 雨の量が 1 のときの雨粒の数。Quest で 72fps を保てる数にする */
const MAX_DROPS = 2400;
/** 雨粒を降らせる範囲。利用者の頭の周りの半径（m）と、降り始める高さ（m） */
const AREA_RADIUS = 12;
const TOP_HEIGHT = 14;
/** 落ちる速さ（m/秒）の範囲と、雨粒の筋の長さ（m） */
const FALL_SPEED = { min: 8, max: 11 } as const;
const STREAK_LENGTH = 0.4;
/** 筋の太さ（m）。遠くの筋が細くなりすぎてちらつかないよう、距離 1m ごとに足す太さも決める */
const STREAK_WIDTH = { base: 0.0012, perMeter: 0.00045 } as const;
/** 風の強さが 1 のときの、横に流される速さ（m/秒）。風は東（+X）に向かって吹く */
const WIND_SPEED = 4;
/**
 * 水面に雨が当たって広がる輪。雨の量が 1 のときに1秒に試す数、試す範囲の半径（m）、広がる秒数と最後の半径（m）。
 * 草や土の上では輪は見えないので、小川・海・波打ち際の濡れた砂の上に落ちたときだけ出す
 */
const RIPPLES = { perSecond: 900, radius: 14, seconds: 0.45, size: 0.12, max: 160 } as const;
/** 濡れていく速さと、乾いていく速さ（時定数、秒）。乾くほうをずっと遅くする */
const WETTING = { wet: 6, dry: 40 } as const;
/** 昼の雨の筋の色 */
const RAIN_COLOR = new Color(0xd2dce8);
const RIPPLE_COLOR = new Color(0.2, 0.23, 0.27);

/**
 * 雨粒を、利用者の頭の周りに降らせる（Issue #8）。
 *
 * 1粒は、落ちる向きに伸びた細い板で、頭の側を太く、尾を細く透明にした筋として描く。板は GPU の中で
 * 視線に向け、どこから見ても厚みのある筋に見えるようにする。足元の地面には、雨が当たって広がる輪を出す。
 * 粒の数は風景のパラメーターの雨の量に合わせて増減する。配列は init で一度だけ作り、update では書き換えるだけにする
 */
export class RainSystem extends createSystem({}) {
  private geometry!: InstancedBufferGeometry;
  private material!: MeshBasicMaterial;
  /** 空の明るさ（0〜1）。雨の筋と輪は光を受けない素材なので、夜は暗くする */
  private light = 1;
  private dropAttr!: InstancedBufferAttribute;
  private drops!: Float32Array; // x, y, z, speed の4つずつ（そのまま GPU に送る）
  private head!: Vector3;
  private windUniform = { value: 0 };
  private ripples!: InstancedMesh;
  private rippleState!: Float32Array; // x, y, z, 経った秒数（負なら使っていない）
  private nextRipple = 0;
  private rippleCarry = 0;
  private readonly matrix = new Matrix4();
  private readonly flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
  private readonly at = new Vector3();
  private readonly scale = new Vector3();
  private readonly color = new Color();

  init(): void {
    this.head = new Vector3();
    this.drops = new Float32Array(MAX_DROPS * 4);
    for (let i = 0; i < MAX_DROPS; i += 1) this.respawn(i, Math.random() * TOP_HEIGHT);

    // 板の4つの角。corner.x は横（-1〜1）、corner.y は尾（0）から頭（1）
    this.geometry = new InstancedBufferGeometry();
    this.geometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3),
    );
    this.geometry.setIndex([0, 1, 2, 2, 1, 3]);
    this.dropAttr = new InstancedBufferAttribute(this.drops, 4);
    this.dropAttr.setUsage(DynamicDrawUsage);
    this.geometry.setAttribute('drop', this.dropAttr);
    this.geometry.instanceCount = 0;

    const material = new MeshBasicMaterial({
      color: RAIN_COLOR,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      fog: true,
    });
    const wind = this.windUniform;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uWind = wind;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute vec4 drop;
uniform float uWind;
varying float vAlong;
varying float vNear;`,
        )
        .replace(
          '#include <begin_vertex>',
          `// 落ちる向き（風で傾く）に沿って尾を伸ばし、視線と直角の向きに幅を付ける
vec3 fall = normalize(vec3(uWind, -drop.w, 0.0));
vec3 toCam = cameraPosition - drop.xyz;
vec3 side = normalize(cross(fall, toCam));
float width = ${STREAK_WIDTH.base.toFixed(5)} + length(toCam) * ${STREAK_WIDTH.perMeter.toFixed(5)};
// 頭は太く、尾は細くする
float taper = mix(0.25, 1.0, position.y);
vec3 transformed = drop.xyz - fall * ${STREAK_LENGTH.toFixed(3)} * (1.0 - position.y) + side * position.x * width * taper;
vAlong = position.y;
// 目の前を通る筋は太く見えすぎるので、近いほど薄くする
vNear = smoothstep(0.4, 1.6, length(toCam));`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vAlong;\nvarying float vNear;')
        .replace(
          '#include <alphamap_fragment>',
          '#include <alphamap_fragment>\n// 尾に向かって透明にする\ndiffuseColor.a *= vAlong * vAlong * vNear;',
        );
    };
    this.material = material;
    const mesh = new Mesh(this.geometry, material);
    mesh.name = 'Rain';
    mesh.frustumCulled = false;
    const entity = this.world.createTransformEntity(mesh, { persistent: true });
    this.cleanupFuncs.push(() => entity.dispose());

    // 足元の輪。加算で描き、色を暗くして消す
    this.rippleState = new Float32Array(RIPPLES.max * 4);
    for (let i = 0; i < RIPPLES.max; i += 1) this.rippleState[i * 4 + 3] = -1;
    this.ripples = new InstancedMesh(
      new RingGeometry(0.8, 1, 24),
      new MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: AdditiveBlending, depthWrite: false }),
      RIPPLES.max,
    );
    this.ripples.instanceMatrix.setUsage(DynamicDrawUsage);
    this.ripples.count = 0;
    this.ripples.frustumCulled = false;
    this.ripples.name = 'RainRipples';
    this.color.setRGB(0, 0, 0);
    for (let i = 0; i < RIPPLES.max; i += 1) this.ripples.setColorAt(i, this.color);
    const rippleEntity = this.world.createTransformEntity(this.ripples, { persistent: true });
    this.cleanupFuncs.push(() => rippleEntity.dispose());
  }

  update(delta: number): void {
    const { amount } = latestScene.params.precipitation;
    const active = Math.floor(amount * MAX_DROPS);
    this.geometry.instanceCount = active;
    // 空の地平線の明るさから、雨の筋と輪の明るさを決める
    const [hr, hg, hb] = latestScene.params.sky.horizon;
    this.light = Math.min(1, 0.06 + (0.2126 * hr + 0.7152 * hg + 0.0722 * hb) * 1.7);
    this.material.color.copy(RAIN_COLOR).multiplyScalar(this.light);
    // 地面・岩・木の濡れ具合を、雨の量に向けて近づける
    const target = Math.min(1, amount * 1.6);
    const tau = target > natureWetness.value ? WETTING.wet : WETTING.dry;
    natureWetness.value += (target - natureWetness.value) * (1 - Math.exp(-delta / tau));
    this.updateRipples(amount, delta);
    if (active === 0) return;

    this.player.head.getWorldPosition(this.head);
    const wind = Math.min(1, latestScene.params.wind + breath.gust * 0.5) * WIND_SPEED;
    this.windUniform.value = wind;
    const d = this.drops;
    for (let i = 0; i < active; i += 1) {
      const o = i * 4;
      d[o] += wind * delta;
      d[o + 1] -= d[o + 3] * delta;
      if (d[o + 1] < this.player.position.y - 0.5 || Math.abs(d[o] - this.head.x) > AREA_RADIUS) {
        this.respawn(i, this.head.y + TOP_HEIGHT - 1.6);
      }
    }
    // 降っている粒の分だけを GPU に送る
    this.dropAttr.clearUpdateRanges();
    this.dropAttr.addUpdateRange(0, active * 4);
    this.dropAttr.needsUpdate = true;
  }

  /** 足元に雨の当たる輪を出し、広げながら薄くする */
  private updateRipples(amount: number, delta: number): void {
    const s = this.rippleState;
    if (amount > 0) {
      this.rippleCarry += RIPPLES.perSecond * amount * delta;
      const place = environment.selection.place;
      const origin = this.player.position;
      while (this.rippleCarry >= 1) {
        this.rippleCarry -= 1;
        const r = RIPPLES.radius * Math.sqrt(Math.random());
        const a = Math.random() * Math.PI * 2;
        const x = origin.x + Math.cos(a) * r;
        const z = origin.z + Math.sin(a) * r;
        const y = this.waterY(place, x, z);
        if (y == null) continue;
        const i = this.nextRipple;
        this.nextRipple = (this.nextRipple + 1) % RIPPLES.max;
        s[i * 4] = x;
        s[i * 4 + 1] = y + 0.012;
        s[i * 4 + 2] = z;
        s[i * 4 + 3] = Math.random() * 0.03;
      }
    }
    let count = 0;
    for (let i = 0; i < RIPPLES.max; i += 1) {
      if (s[i * 4 + 3] < 0) continue;
      s[i * 4 + 3] += delta;
      const t = s[i * 4 + 3] / RIPPLES.seconds;
      if (t >= 1) {
        s[i * 4 + 3] = -1;
        continue;
      }
      const size = RIPPLES.size * (0.15 + 0.85 * Math.sqrt(t));
      this.at.set(s[i * 4], s[i * 4 + 1], s[i * 4 + 2]);
      this.scale.set(size, size, size);
      this.matrix.compose(this.at, this.flat, this.scale);
      this.ripples.setMatrixAt(count, this.matrix);
      this.color.copy(RIPPLE_COLOR).multiplyScalar((1 - t) ** 2 * this.light);
      this.ripples.setColorAt(count, this.color);
      count += 1;
    }
    this.ripples.count = count;
    if (count > 0) {
      this.ripples.instanceMatrix.needsUpdate = true;
      if (this.ripples.instanceColor) this.ripples.instanceColor.needsUpdate = true;
    }
  }

  /** 雨の当たる水面の高さ。小川・海・波打ち際の濡れた砂の上でなければ null */
  private waterY(place: 'forest' | 'coast', x: number, z: number): number | null {
    if (place === 'coast') return x < SHORE_X + 2.5 ? Math.max(beachHeight(x, z), SEA_LEVEL) : null;
    if (Math.abs(z - streamZ(x)) < STREAM.width / 2 - 0.1) return STREAM.waterY;
    return null;
  }

  /** i 番目の雨粒を、頭の周りの円の中の、高さ y に置き直す */
  private respawn(i: number, y: number): void {
    const r = AREA_RADIUS * Math.sqrt(Math.random());
    const a = Math.random() * Math.PI * 2;
    const o = i * 4;
    this.drops[o] = this.head.x + Math.cos(a) * r;
    this.drops[o + 1] = y;
    this.drops[o + 2] = this.head.z + Math.sin(a) * r;
    this.drops[o + 3] = FALL_SPEED.min + Math.random() * (FALL_SPEED.max - FALL_SPEED.min);
  }
}
