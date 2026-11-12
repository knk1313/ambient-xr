/**
 * 2つのパラメーターの間を補間する（Issue #8、#11）。天気や場所を切り替えたときの移り変わりに使う。
 */

import type { Rgb } from './config.js';
import { lerp, lerpRgb } from './keyframes.js';
import type { SceneParams } from './scene-params.js';
import { SOUNDS, type SoundscapeParams } from './soundscape-params.js';

/** 0〜1 を、始めと終わりがゆっくりになる曲線に写す */
export function easeInOut(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

const lerpPosition = (
  a: { azimuthDeg: number; elevationDeg: number },
  b: { azimuthDeg: number; elevationDeg: number },
  t: number,
) => {
  // 方位は 359度と 1度の間を近い向きに回す
  const d = ((((b.azimuthDeg - a.azimuthDeg) % 360) + 540) % 360) - 180;
  return {
    azimuthDeg: (((a.azimuthDeg + d * t) % 360) + 360) % 360,
    elevationDeg: lerp(a.elevationDeg, b.elevationDeg, t),
  };
};

const lerpLight = (
  a: SceneParams['sun'],
  b: SceneParams['sun'],
  t: number,
): SceneParams['sun'] => ({
  ...lerpPosition(a, b, t),
  intensity: lerp(a.intensity, b.intensity, t),
  color: lerpRgb(a.color as Rgb, b.color as Rgb, t),
});

/** 風景のパラメーターを t（0〜1）で補間する。時間帯と降水の種類は、半分を過ぎたら b に切り替える */
export function blendSceneParams(a: SceneParams, b: SceneParams, t: number): SceneParams {
  const late = t >= 0.5;
  return {
    period: late ? b.period : a.period,
    sky: { zenith: lerpRgb(a.sky.zenith, b.sky.zenith, t), horizon: lerpRgb(a.sky.horizon, b.sky.horizon, t) },
    sun: lerpLight(a.sun, b.sun, t),
    moon: lerpLight(a.moon, b.moon, t),
    ambientIntensity: lerp(a.ambientIntensity, b.ambientIntensity, t),
    cloudCover: lerp(a.cloudCover, b.cloudCover, t),
    fogDensity: lerp(a.fogDensity, b.fogDensity, t),
    precipitation: {
      // 雨の量は、降らない側を 0 として補間する。粒の数が少しずつ増える・減る
      kind: a.precipitation.kind === 'rain' || b.precipitation.kind === 'rain' ? 'rain' : 'none',
      amount: lerp(a.precipitation.amount, b.precipitation.amount, t),
    },
    wind: lerp(a.wind, b.wind, t),
  };
}

/** 自然音の音量を t（0〜1）で補間する */
export function blendSoundscapeParams(
  a: SoundscapeParams,
  b: SoundscapeParams,
  t: number,
): SoundscapeParams {
  const out = { ...a };
  for (const sound of SOUNDS) {
    out[sound] = lerp(a[sound], b[sound], t);
  }
  return out;
}
