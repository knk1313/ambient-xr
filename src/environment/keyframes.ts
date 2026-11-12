import type { HourKeyframes, Rgb } from './config.js';

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerpRgb = (a: Rgb, b: Rgb, t: number): Rgb => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];

/**
 * 時刻のキーフレームから、hour のときの前後の値と補間の割合を返す。
 * 最後のキーフレームから24時（= 最初のキーフレーム + 24）まではつないで補間する。
 */
function locate<T>(frames: HourKeyframes<T>, hour: number): [T, T, number] {
  const h = ((hour % 24) + 24) % 24;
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
