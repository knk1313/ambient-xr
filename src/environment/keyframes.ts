import { lerp, lerpRgb, type Rgb } from '../lib/math.js';
import type { HourKeyframes } from './config.js';
import { wrapHour } from './state.js';

/**
 * 時刻のキーフレームから、hour のときの前後の値と補間の割合を返す。
 * 最後のキーフレームから24時（= 最初のキーフレーム + 24）まではつないで補間する。
 */
function locate<T>(frames: HourKeyframes<T>, hour: number): [T, T, number] {
  const h = wrapHour(hour);
  for (let i = 0; i < frames.length; i += 1) {
    const [h0, v0] = frames[i];
    const [h1, v1] = i + 1 < frames.length ? frames[i + 1] : [frames[0][0] + 24, frames[0][1]];
    if (h >= h0 && h < h1) {
      return [v0, v1, (h - h0) / (h1 - h0)];
    }
  }
  // 最初のキーフレームより前の時刻は、前日の最後のキーフレームからつなぐ
  const [hl, vl] = frames[frames.length - 1];
  const [hf, vf] = frames[0];
  return [vl, vf, (h + 24 - hl) / (hf + 24 - hl)];
}

export function sampleNumber(frames: HourKeyframes<number>, hour: number): number {
  const [a, b, t] = locate(frames, hour);
  return lerp(a, b, t);
}

export function sampleSky(
  frames: HourKeyframes<{ zenith: Rgb; horizon: Rgb }>,
  hour: number,
): { zenith: Rgb; horizon: Rgb } {
  const [a, b, t] = locate(frames, hour);
  return { zenith: lerpRgb(a.zenith, b.zenith, t), horizon: lerpRgb(a.horizon, b.horizon, t) };
}
