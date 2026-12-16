import { describe, expect, it } from 'vitest';
import { makeRandom } from '../../lib/random.js';
import { makeGaussian, NoiseSynth } from './noise-synth.js';

function std(x: Float32Array): number {
  let s = 0;
  for (const v of x) s += v * v;
  return Math.sqrt(s / x.length);
}

describe('ノイズの枝の雑音', () => {
  it('正規分布の乱数は、平均 0、標準偏差 1 になる', () => {
    const g = makeGaussian(makeRandom(3));
    const xs = Float32Array.from({ length: 20000 }, g);
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(Math.abs(mean)).toBeLessThan(0.03);
    expect(std(xs)).toBeCloseTo(1, 1);
  });

  it('すべての帯域の振幅が a なら、標準偏差 a の雑音になる（フレームの境目で揺れない）', () => {
    const hop = 48;
    const bands = 8;
    const frames = 200;
    const synth = new NoiseSynth(hop, bands, makeGaussian(makeRandom(5)));
    const amp = new Float32Array(bands * frames).fill(0.3);
    const out = new Float32Array(frames * hop);
    synth.synth(amp, frames, out, new Float64Array((frames + 1) * hop));
    expect(std(out)).toBeCloseTo(0.3, 1);
    // フレームの中の位置ごとに分散を見て、境目で下がらないことを確かめる
    const byPhase = Array.from({ length: hop }, (_, p) => {
      let s = 0;
      for (let t = 1; t < frames - 1; t += 1) s += out[t * hop + p] ** 2;
      return Math.sqrt(s / (frames - 2));
    });
    expect(Math.min(...byPhase)).toBeGreaterThan(0.3 * 0.8);
    expect(Math.max(...byPhase)).toBeLessThan(0.3 * 1.2);
  });

  it('振幅が 0 の帯域は鳴らない', () => {
    const synth = new NoiseSynth(16, 4, makeGaussian(makeRandom(1)));
    const out = new Float32Array(10 * 16);
    synth.synth(new Float32Array(4 * 10), 10, out, new Float64Array(11 * 16));
    expect(std(out)).toBe(0);
  });
});
