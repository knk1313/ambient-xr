/**
 * 環境光（IBL）の色と明るさ（Issue #8）。AtmosphereSystem が IBLGradient に書く。
 *
 * 環境光の作り直しは PMREM の計算で重いため、値が目に見えて変わったときだけ作り直す。
 * その判断（iblChanged）をここに置き、Node でテストできるようにする
 */

import type { Rgb } from '../lib/math.js';
import type { SceneParams } from './scene-params.js';

/** 地面の側の色の、地平線の色に対する明るさ */
export const GROUND_SHADE = 0.35;
/** 環境光の明るさの倍率 */
export const IBL_SCALE = 1.6;
/** 色や明るさがこれより大きく変わったら作り直す（0〜1 の値の差） */
export const IBL_CHANGE_THRESHOLD = 0.03;

export interface IblValues {
  sky: Rgb;
  equator: Rgb;
  ground: Rgb;
  intensity: number;
}

/**
 * 風景のパラメーターから、環境光の値を作る。
 * 地面を照らすのは空全体の光なので、空の色は天頂と地平線の中間にする。天頂だけにすると、夕方に地平線が明るくても地面が真っ暗になる
 */
export function iblValues(p: SceneParams): IblValues {
  const z = p.sky.zenith;
  const h = p.sky.horizon;
  return {
    sky: [(z[0] + h[0]) / 2, (z[1] + h[1]) / 2, (z[2] + h[2]) / 2],
    equator: h,
    ground: [h[0] * GROUND_SHADE, h[1] * GROUND_SHADE, h[2] * GROUND_SHADE],
    intensity: p.ambientIntensity * IBL_SCALE,
  };
}

/** 前に作った環境光から、目に見えるほど変わったか。前がなければ true */
export function iblChanged(previous: IblValues | null, next: IblValues, threshold = IBL_CHANGE_THRESHOLD): boolean {
  if (previous == null) return true;
  const diff = (a: Rgb, b: Rgb) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
  return (
    diff(previous.sky, next.sky) > threshold ||
    diff(previous.equator, next.equator) > threshold ||
    diff(previous.ground, next.ground) > threshold ||
    Math.abs(previous.intensity - next.intensity) > threshold
  );
}
