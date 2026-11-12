import {
  createSystem,
  DirectionalLight,
  DomeGradient,
  FogExp2,
  IBLGradient,
  VisibilityState,
} from '@iwsdk/core';
import type { Rgb } from '../environment/config.js';
import type { CelestialPosition } from '../environment/scene-params.js';
import { environment, latestScene } from '../runtime/environment.js';

/** 風景のパラメーターを計算し直す間隔（秒）。空の色はゆっくり変わるため、毎フレームは要らない */
const SCENE_REFRESH_SECONDS = 0.1;
/**
 * 環境光（IBL）を作り直す間隔（秒）。IBL の更新は PMREM の計算で重いため、間隔を空ける。
 * 天気の切り替えの最中は短くし、移り変わりに付いていけるようにする
 */
const IBL_REFRESH_SECONDS = { steady: 4, transitioning: 0.5 } as const;
/** 太陽と月の光源を置く距離（m）。向きだけが効く */
const LIGHT_DISTANCE = 50;
/** 地面の側の色の、地平線の色に対する明るさ */
const GROUND_SHADE = 0.35;
/** 場所の切り替えの真ん中で足す霧の濃さ。景色がほぼ見えなくなる濃さにする */
const VEIL_FOG_DENSITY = 0.6;
/** 空のドームと環境光の明るさの倍率 */
const IBL_SCALE = 1.6;

/**
 * 時刻と天気で、空・太陽と月の光・環境光・霧を変える（Issue #8）。
 *
 * 時刻は経過時間で進み、天気の切り替えは environment が補間する。
 * 空はレベルの root の DomeGradient、環境光は IBLGradient で描く。
 */
export class AtmosphereSystem extends createSystem({}) {
  private sun!: DirectionalLight;
  private moon!: DirectionalLight;
  private fog!: FogExp2;
  private sinceScene = 0;
  private sinceIbl = Number.POSITIVE_INFINITY;
  private readonly iblSky: [number, number, number] = [0, 0, 0];
  private readonly veiledZenith: [number, number, number] = [0, 0, 0];

  init(): void {
    this.sun = new DirectionalLight(0xffffff, 0);
    this.moon = new DirectionalLight(0xffffff, 0);
    this.sun.name = 'SunLight';
    this.moon.name = 'MoonLight';
    const sunEntity = this.world.createTransformEntity(this.sun, { persistent: true });
    const moonEntity = this.world.createTransformEntity(this.moon, { persistent: true });
    this.fog = new FogExp2(0x000000, 0);
    this.world.scene.fog = this.fog;
    this.cleanupFuncs.push(
      () => sunEntity.dispose(),
      () => moonEntity.dispose(),
      () => {
        if (this.world.scene.fog === this.fog) this.world.scene.fog = null;
      },
    );
    this.apply(true);
  }

  update(delta: number): void {
    // ヘッドセットを外している間（ぼかし表示）は時間を止める
    if (this.world.visibilityState.peek() !== VisibilityState.VisibleBlurred) {
      environment.advance(delta);
    }
    this.sinceScene += delta;
    this.sinceIbl += delta;
    if (this.sinceScene < SCENE_REFRESH_SECONDS) return;
    this.sinceScene = 0;
    const iblInterval = environment.transitioning
      ? IBL_REFRESH_SECONDS.transitioning
      : IBL_REFRESH_SECONDS.steady;
    this.apply(this.sinceIbl >= iblInterval);
  }

  private apply(refreshIbl: boolean): void {
    const p = environment.sceneParams();
    latestScene.params = p;

    this.placeLight(this.sun, p.sun, p.sun.intensity * 2.2, p.sun.color);
    this.placeLight(this.moon, p.moon, p.moon.intensity * 2.2, p.moon.color);

    // 場所の切り替えの間は、霧を濃くし、空も地平線の色に寄せて景色を隠す
    const veil = environment.placeVeil();
    this.fog.color.setRGB(...p.sky.horizon);
    this.fog.density = p.fogDensity + VEIL_FOG_DENSITY * veil * veil;
    const zenith = this.veiled(p.sky.zenith, p.sky.horizon, veil);

    const root = this.world.activeLevel.peek();
    if (root == null) return;
    if (root.hasComponent(DomeGradient)) {
      this.writeGradient(root.getVectorView(DomeGradient, 'sky'), zenith, 1);
      this.writeGradient(root.getVectorView(DomeGradient, 'equator'), p.sky.horizon, 1);
      this.writeGradient(root.getVectorView(DomeGradient, 'ground'), p.sky.horizon, GROUND_SHADE);
      root.setValue(DomeGradient, 'intensity', 1);
      root.setValue(DomeGradient, '_needsUpdate', true);
    }
    if (refreshIbl && root.hasComponent(IBLGradient)) {
      this.sinceIbl = 0;
      // 地面を照らすのは空全体の光なので、環境光の空の色は天頂と地平線の中間にする。
      // 天頂だけにすると、夕方に地平線が明るくても地面が真っ暗になる
      const z = p.sky.zenith;
      const h = p.sky.horizon;
      this.iblSky[0] = (z[0] + h[0]) / 2;
      this.iblSky[1] = (z[1] + h[1]) / 2;
      this.iblSky[2] = (z[2] + h[2]) / 2;
      this.writeGradient(root.getVectorView(IBLGradient, 'sky'), this.iblSky, 1);
      this.writeGradient(root.getVectorView(IBLGradient, 'equator'), p.sky.horizon, 1);
      this.writeGradient(root.getVectorView(IBLGradient, 'ground'), p.sky.horizon, GROUND_SHADE);
      root.setValue(IBLGradient, 'intensity', p.ambientIntensity * IBL_SCALE);
      root.setValue(IBLGradient, '_needsUpdate', true);
    }
  }

  /** 方位（北 = -Z、東 = +X）と高度から光源を置く。地平線の下にあるときは消す */
  private placeLight(
    light: DirectionalLight,
    position: CelestialPosition,
    intensity: number,
    color: Rgb,
  ): void {
    const az = (position.azimuthDeg * Math.PI) / 180;
    const el = (position.elevationDeg * Math.PI) / 180;
    light.position.set(
      Math.sin(az) * Math.cos(el) * LIGHT_DISTANCE,
      Math.sin(el) * LIGHT_DISTANCE,
      -Math.cos(az) * Math.cos(el) * LIGHT_DISTANCE,
    );
    light.intensity = position.elevationDeg > 0 ? intensity : 0;
    light.color.setRGB(...color);
  }

  /** 天頂の色を、霧の濃さに合わせて地平線の色に寄せる */
  private veiled(zenith: Rgb, horizon: Rgb, veil: number): Rgb {
    const v = this.veiledZenith;
    v[0] = zenith[0] + (horizon[0] - zenith[0]) * veil;
    v[1] = zenith[1] + (horizon[1] - zenith[1]) * veil;
    v[2] = zenith[2] + (horizon[2] - zenith[2]) * veil;
    return v;
  }

  private writeGradient(view: { [index: number]: number }, rgb: Rgb, scale: number): void {
    view[0] = rgb[0] * scale;
    view[1] = rgb[1] * scale;
    view[2] = rgb[2] * scale;
    view[3] = 1;
  }
}
