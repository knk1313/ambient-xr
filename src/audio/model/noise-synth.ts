/**
 * モデルのノイズの枝の雑音を作る（nature-audio-gen の NoiseSynth と同じ計算）。
 *
 * フレームごとの周波数帯の振幅から、フィルターを掛けた白色雑音を作る。フレームの間隔は hop、
 * 1フレームの長さは 2 × hop で、ハン窓の平方根を掛けて半分ずつ重ねて足す。
 * Python 版は白色雑音を FFT してから振幅を掛けるが、白色雑音の FFT は各ビンが独立な正規分布
 * なので、ここでは周波数の側で直接乱数を取り、逆 FFT を1回だけにする
 */

import { RealInverseFFT } from './fft.js';

export class NoiseSynth {
  private readonly n: number;
  private readonly ifft: RealInverseFFT;
  private readonly window: Float64Array;
  private readonly lower: Int32Array;
  private readonly upper: Int32Array;
  private readonly frac: Float64Array;
  private readonly re: Float64Array;
  private readonly im: Float64Array;
  private readonly frame: Float64Array;

  constructor(
    readonly hop: number,
    readonly bands: number,
    private readonly gaussian: () => number,
  ) {
    const n = 2 * hop;
    const bins = n / 2 + 1;
    this.n = n;
    this.ifft = new RealInverseFFT(n);
    this.window = new Float64Array(n);
    for (let i = 0; i < n; i += 1) this.window[i] = Math.sqrt(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
    // 帯域 → ビンの線形補間（Python 版の interp の行列と同じ）
    this.lower = new Int32Array(bins);
    this.upper = new Int32Array(bins);
    this.frac = new Float64Array(bins);
    for (let k = 0; k < bins; k += 1) {
      const pos = bins === 1 ? 0 : (k * (bands - 1)) / (bins - 1);
      const lo = Math.min(Math.floor(pos), bands - 1);
      this.lower[k] = lo;
      this.upper[k] = Math.min(lo + 1, bands - 1);
      this.frac[k] = pos - lo;
    }
    this.re = new Float64Array(bins);
    this.im = new Float64Array(bins);
    this.frame = new Float64Array(n);
  }

  /**
   * amplitude は1本の音の (bands, frames) を行の順に並べたもの。frames × hop 個の雑音を out に書く。
   * work は (frames + 1) × hop 個の作業用の配列
   */
  synth(amplitude: Float32Array, frames: number, out: Float32Array, work: Float64Array): void {
    const { n, hop, re, im, frame, window } = this;
    const bins = n / 2 + 1;
    work.fill(0, 0, (frames + 1) * hop);
    // 白色雑音（分散1、長さ n）の FFT は、端のビンが分散 n の実数、ほかは実部と虚部が分散 n/2
    const edge = Math.sqrt(n);
    const inner = Math.sqrt(n / 2);
    for (let t = 0; t < frames; t += 1) {
      for (let k = 0; k < bins; k += 1) {
        const a = amplitude[this.lower[k] * frames + t];
        const b = amplitude[this.upper[k] * frames + t];
        const gain = a + (b - a) * this.frac[k];
        if (k === 0 || k === bins - 1) {
          re[k] = this.gaussian() * edge * gain;
          im[k] = 0;
        } else {
          re[k] = this.gaussian() * inner * gain;
          im[k] = this.gaussian() * inner * gain;
        }
      }
      this.ifft.transform(re, im, frame);
      // フレーム t は (t - 1/2) × hop から始まる。work は -hop/2 の位置を 0 とする
      const start = t * hop;
      for (let i = 0; i < n; i += 1) work[start + i] += frame[i] * window[i];
    }
    const half = hop / 2;
    for (let i = 0; i < frames * hop; i += 1) out[i] = work[half + i];
  }
}

/** 標準正規分布の乱数を返す関数を作る（Box-Muller 法）。rand は 0 以上 1 未満の一様乱数 */
export function makeGaussian(rand: () => number): () => number {
  let spare: number | null = null;
  return () => {
    if (spare != null) {
      const v = spare;
      spare = null;
      return v;
    }
    const u = 1 - rand();
    const v = rand();
    const r = Math.sqrt(-2 * Math.log(u));
    spare = r * Math.sin(2 * Math.PI * v);
    return r * Math.cos(2 * Math.PI * v);
  };
}
