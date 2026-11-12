/**
 * 体験の開始からの経過時間で、時刻と雨の強さを進める（Issue #6）。
 *
 * どちらも経過時間（秒）とシードだけから決まる純粋な関数にした。フレームごとに状態を持ち回らずに済み、
 * 同じシードなら同じ移り変わりを再現できる。
 */

import { CLOCK, RAIN_INTENSITY } from './config.js';
import { randomAt } from '../lib/random.js';
import { type EnvironmentState, type UserSelection, wrapHour } from './state.js';

/** 経過時間から時刻を求める。12時から始まり、現実の1分で1時間進み、24時で0時に戻る */
export function hourAt(elapsedSeconds: number): number {
  return wrapHour(CLOCK.startHour + elapsedSeconds / CLOCK.secondsPerHour);
}

/**
 * 1次元のなめらかな乱数（バリューノイズ）。periodSeconds ごとに乱数の値を置き、間を滑らかにつなぐ。
 * 0 以上 1 未満を返す
 */
function smoothNoise(seconds: number, periodSeconds: number, seed: number): number {
  const x = seconds / periodSeconds;
  const i = Math.floor(x);
  const f = x - i;
  const s = f * f * (3 - 2 * f);
  return randomAt(seed, i) * (1 - s) + randomAt(seed, i + 1) * s;
}

/**
 * 経過時間から雨の強さを求める。ゆっくりした波（小雨と本降りの行き来）に、短い波（強弱のむら）を重ねる。
 * RAIN_INTENSITY.min〜max の範囲を返す
 */
export function rainIntensityAt(elapsedSeconds: number, seed: number): number {
  const { min, max, slow, fast } = RAIN_INTENSITY;
  const slowNoise = smoothNoise(elapsedSeconds, slow.periodSeconds, seed);
  const fastNoise = smoothNoise(elapsedSeconds, fast.periodSeconds, seed + 1);
  const n = slowNoise * slow.weight + fastNoise * fast.weight;
  return min + (max - min) * n;
}

/** 利用者の選択と経過時間から、その時点の環境を組み立てる */
export function environmentAt(
  selection: UserSelection,
  elapsedSeconds: number,
  seed: number,
): EnvironmentState {
  return {
    ...selection,
    hour: hourAt(elapsedSeconds),
    intensity: selection.weather === 'rain' ? rainIntensityAt(elapsedSeconds, seed) : 0,
  };
}
