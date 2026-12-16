/**
 * 学習済みのデコーダーで、途切れない自然音を少しずつ生成する（nature-audio-gen の stream.py と同じ手順）。
 *
 * 潜在の系列を前に伸ばしながら、chunkFrames フレームずつデコードする。デコーダーは時間方向に左右を見る
 * 畳み込みなので、切り出す区間の前後に contextFrames フレームの潜在を足してデコードする。
 * ノイズの枝は区切りの前後で雑音がつながらないので、1フレーム分（hop）を等パワーで重ねてつなぐ。
 * 天気の強さ（0〜1）は、潜在を取る正規分布の標準偏差（温度）に変え、フレームごとに少しずつ近づける
 */

import { NoiseSynth } from './noise-synth.js';

/** デコーダー（ONNX）の出力。wave は (channels, frames × hop)、amplitude は (channels, bands, frames) */
export interface Decoded {
  wave: Float32Array;
  amplitude: Float32Array;
}

/** 潜在 z（channels, latentDim, frames を行の順に並べたもの）をデコードする */
export type Decode = (z: Float32Array, channels: number, frames: number) => Promise<Decoded>;

export interface ModelShape {
  sampleRate: number;
  hop: number;
  latentDim: number;
  noiseBands: number;
  /** 音の大きさをそろえる倍率 */
  gain: number;
}

export interface LatentStreamOptions {
  chunkFrames: number;
  contextFrames: number;
  temperatureMin: number;
  temperatureMax: number;
  smoothingSeconds: number;
}

export class LatentStream {
  private readonly windowFrames: number;
  /** デコードする窓の潜在 (channels, latentDim, windowFrames)。左の文脈、区間、右の文脈の順 */
  private readonly window: Float32Array;
  private readonly alpha: number;
  private target: number;
  temperature: number;
  private readonly noise: NoiseSynth | null;
  private readonly noiseOut: Float32Array;
  private readonly noiseWork: Float64Array;
  private readonly amp: Float32Array;
  /** 前の区間の、区切りの後ろの1フレーム分の雑音 (channels, hop) */
  private tail: Float32Array | null = null;
  private readonly fadeIn: Float32Array;
  private readonly fadeOut: Float32Array;

  constructor(
    private readonly decode: Decode,
    private readonly shape: ModelShape,
    readonly channels: number,
    private readonly options: LatentStreamOptions,
    private readonly gaussian: () => number,
    intensity = 0.5,
  ) {
    const { chunkFrames, contextFrames } = options;
    this.windowFrames = contextFrames + chunkFrames + contextFrames;
    this.alpha = 1 - Math.exp(-(shape.hop / shape.sampleRate) / Math.max(options.smoothingSeconds, 1e-6));
    this.target = this.toTemperature(intensity);
    this.temperature = this.target;
    this.window = new Float32Array(channels * shape.latentDim * this.windowFrames);
    this.fill(0, this.windowFrames);
    this.noise = shape.noiseBands > 0 ? new NoiseSynth(shape.hop, shape.noiseBands, gaussian) : null;
    this.noiseOut = new Float32Array(this.windowFrames * shape.hop);
    this.noiseWork = new Float64Array((this.windowFrames + 1) * shape.hop);
    this.amp = new Float32Array(Math.max(1, shape.noiseBands) * this.windowFrames);
    this.fadeIn = new Float32Array(shape.hop);
    this.fadeOut = new Float32Array(shape.hop);
    for (let i = 0; i < shape.hop; i += 1) {
      const t = ((i + 0.5) / shape.hop) * (Math.PI / 2);
      this.fadeIn[i] = Math.sin(t);
      this.fadeOut[i] = Math.cos(t);
    }
  }

  get chunkSamples(): number {
    return this.options.chunkFrames * this.shape.hop;
  }

  setIntensity(intensity: number): void {
    this.target = this.toTemperature(intensity);
  }

  private toTemperature(intensity: number): number {
    const x = Math.min(Math.max(intensity, 0), 1);
    const { temperatureMin: lo, temperatureMax: hi } = this.options;
    return lo + (hi - lo) * x;
  }

  /** 窓のフレーム from から to までに、新しい潜在を取る。温度はフレームごとに目標へ近づける */
  private fill(from: number, to: number): void {
    const { latentDim } = this.shape;
    const W = this.windowFrames;
    for (let t = from; t < to; t += 1) {
      this.temperature += (this.target - this.temperature) * this.alpha;
      for (let c = 0; c < this.channels; c += 1) {
        for (let d = 0; d < latentDim; d += 1) {
          this.window[(c * latentDim + d) * W + t] = this.gaussian() * this.temperature;
        }
      }
    }
  }

  /** 次の区間の音を、(channels, chunkSamples) を行の順に並べた float32 で返す */
  async next(): Promise<Float32Array> {
    const { contextFrames: ctx, chunkFrames: n } = this.options;
    const { hop, latentDim, noiseBands, gain } = this.shape;
    const W = this.windowFrames;
    const { wave, amplitude } = await this.decode(this.window, this.channels, W);
    const chunk = n * hop;
    const start = ctx * hop;
    const out = new Float32Array(this.channels * chunk);
    const nextTail = new Float32Array(this.channels * hop);
    for (let c = 0; c < this.channels; c += 1) {
      const waveRow = c * W * hop;
      for (let i = 0; i < chunk; i += 1) out[c * chunk + i] = wave[waveRow + start + i];
      if (this.noise == null) continue;
      this.amp.set(amplitude.subarray(c * noiseBands * W, (c + 1) * noiseBands * W));
      this.noise.synth(this.amp, W, this.noiseOut, this.noiseWork);
      const row = c * chunk;
      for (let i = 0; i < chunk; i += 1) {
        let v = this.noiseOut[start + i];
        if (this.tail != null && i < hop) v = this.tail[c * hop + i] * this.fadeOut[i] + v * this.fadeIn[i];
        out[row + i] += v;
      }
      nextTail.set(this.noiseOut.subarray(start + chunk, start + chunk + hop), c * hop);
    }
    if (this.noise != null) this.tail = nextTail;
    for (let i = 0; i < out.length; i += 1) out[i] *= gain;

    // 窓を区間の長さだけ前に進め、右に新しい潜在を足す
    for (let row = 0; row < this.channels * latentDim; row += 1) {
      this.window.copyWithin(row * W, row * W + n, (row + 1) * W);
    }
    this.fill(W - n, W);
    return out;
  }
}
