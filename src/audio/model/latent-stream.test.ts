import { describe, expect, it } from 'vitest';
import { makeRandom } from '../../lib/random.js';
import { type Decode, LatentStream, type ModelShape } from './latent-stream.js';
import { makeGaussian } from './noise-synth.js';

const OPTIONS = { chunkFrames: 5, contextFrames: 3, temperatureMin: 1, temperatureMax: 1, smoothingSeconds: 1 };

/** 時間方向を見ない仮のデコーダー：フレームの潜在の最初の次元を、hop 個並べる。ノイズの振幅は 0 */
function pointwise(shape: ModelShape, seen: number[][]): Decode {
  return async (z, channels, frames) => {
    const wave = new Float32Array(channels * frames * shape.hop);
    for (let c = 0; c < channels; c += 1) {
      for (let t = 0; t < frames; t += 1) {
        const v = z[(c * shape.latentDim + 0) * frames + t];
        wave.fill(v, (c * frames + t) * shape.hop, (c * frames + t + 1) * shape.hop);
      }
    }
    seen.push(Array.from(z.subarray(0, frames)));
    return { wave, amplitude: new Float32Array(channels * Math.max(1, shape.noiseBands) * frames) };
  };
}

describe('途切れない生成', () => {
  it('区切りながら生成した音は、潜在の系列をそのまま並べたものになる', async () => {
    const shape: ModelShape = { sampleRate: 100, hop: 4, latentDim: 2, noiseBands: 0, gain: 1 };
    const seen: number[][] = [];
    const stream = new LatentStream(pointwise(shape, seen), shape, 1, OPTIONS, makeGaussian(makeRandom(1)));
    const chunks: number[] = [];
    for (let i = 0; i < 4; i += 1) chunks.push(...(await stream.next()));
    // 1回目の窓の左の文脈の後ろから、区間 5 フレームずつが順に出る
    const latents = [...seen[0].slice(3, 8), ...seen[1].slice(3, 8), ...seen[2].slice(3, 8), ...seen[3].slice(3, 8)];
    expect(chunks).toEqual(latents.flatMap((v) => Array(4).fill(Math.fround(v))));
    // 窓は区間の長さだけ進む：前の窓の右側が、次の窓の左側になる
    expect(seen[1].slice(0, 6)).toEqual(seen[0].slice(5, 11));
  });

  it('ノイズの枝があっても、区間の長さとチャネルの数どおりに出し、倍率を掛ける', async () => {
    const shape: ModelShape = { sampleRate: 100, hop: 8, latentDim: 2, noiseBands: 4, gain: 2 };
    const decode: Decode = async (_z, channels, frames) => ({
      wave: new Float32Array(channels * frames * 8).fill(0.25),
      amplitude: new Float32Array(channels * 4 * frames),
    });
    const stream = new LatentStream(decode, shape, 3, OPTIONS, makeGaussian(makeRandom(2)));
    const out = await stream.next();
    expect(out.length).toBe(3 * 5 * 8);
    expect(out.every((v) => v === 0.5)).toBe(true);
  });

  it('強さを変えると、温度は一度には変わらず、目標に近づく', async () => {
    const shape: ModelShape = { sampleRate: 100, hop: 4, latentDim: 2, noiseBands: 0, gain: 1 };
    const options = { ...OPTIONS, temperatureMin: 0.5, temperatureMax: 1.5, smoothingSeconds: 0.5 };
    const stream = new LatentStream(pointwise(shape, []), shape, 1, options, makeGaussian(makeRandom(3)), 0);
    expect(stream.temperature).toBeCloseTo(0.5);
    stream.setIntensity(1);
    await stream.next();
    expect(stream.temperature).toBeGreaterThan(0.5);
    expect(stream.temperature).toBeLessThan(1.5);
    for (let i = 0; i < 100; i += 1) await stream.next();
    expect(stream.temperature).toBeCloseTo(1.5, 3);
  });
});
