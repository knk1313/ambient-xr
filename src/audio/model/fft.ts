/**
 * 長さが 2・3・5 の積の、複素数の FFT と、実数の逆 FFT（ノイズの枝の雑音を作るのに使う）。
 *
 * モデルのフレームの長さは 2 × 480 = 960 で、2 の累乗ではないので、混合基数で分ける。
 * 作業用の配列は最初に確保し、変換のたびには確保しない
 */

export class ComplexFFT {
  private readonly factors: number[] = [];
  private readonly cos: Float64Array;
  private readonly sin: Float64Array;
  private readonly tmpR = new Float64Array(8);
  private readonly tmpI = new Float64Array(8);
  private inR!: Float64Array;
  private inI!: Float64Array;
  private outR!: Float64Array;
  private outI!: Float64Array;
  private sign = -1;

  constructor(readonly n: number) {
    let rest = n;
    for (const p of [4, 2, 3, 5]) {
      while (rest % p === 0) {
        this.factors.push(p);
        rest /= p;
      }
    }
    if (rest !== 1) throw new Error(`FFT の長さ ${n} は 2・3・5 の積でない`);
    this.cos = new Float64Array(n);
    this.sin = new Float64Array(n);
    for (let k = 0; k < n; k += 1) {
      this.cos[k] = Math.cos((2 * Math.PI * k) / n);
      this.sin[k] = Math.sin((2 * Math.PI * k) / n);
    }
  }

  /** 順変換（inverse が false）か逆変換を計算する。逆変換でも 1/n は掛けない */
  transform(inR: Float64Array, inI: Float64Array, outR: Float64Array, outI: Float64Array, inverse = false): void {
    this.inR = inR;
    this.inI = inI;
    this.outR = outR;
    this.outI = outI;
    this.sign = inverse ? 1 : -1;
    this.rec(0, this.n, 0, 1, 0);
  }

  /** 長さ n の DFT を、入力の off から stride おきに取り、出力の outOff から並べる */
  private rec(level: number, n: number, off: number, stride: number, outOff: number): void {
    if (n === 1) {
      this.outR[outOff] = this.inR[off];
      this.outI[outOff] = this.inI[off];
      return;
    }
    const p = this.factors[level];
    const m = n / p;
    for (let r = 0; r < p; r += 1) this.rec(level + 1, m, off + r * stride, stride * p, outOff + r * m);
    const N = this.n;
    const scale = N / n;
    const { outR, outI, tmpR, tmpI, cos, sin, sign } = this;
    for (let k = 0; k < m; k += 1) {
      for (let q = 0; q < p; q += 1) {
        let sr = 0;
        let si = 0;
        const j = k + q * m;
        for (let r = 0; r < p; r += 1) {
          const t = (((r * j) % n) * scale) % N;
          const c = cos[t];
          const s = sign * sin[t];
          const xr = outR[outOff + r * m + k];
          const xi = outI[outOff + r * m + k];
          sr += xr * c - xi * s;
          si += xr * s + xi * c;
        }
        tmpR[q] = sr;
        tmpI[q] = si;
      }
      for (let q = 0; q < p; q += 1) {
        outR[outOff + k + q * m] = tmpR[q];
        outI[outOff + k + q * m] = tmpI[q];
      }
    }
  }
}

/** 実数の信号の逆 FFT（numpy の irfft と同じく 1/n を掛ける） */
export class RealInverseFFT {
  private readonly fft: ComplexFFT;
  private readonly fullR: Float64Array;
  private readonly fullI: Float64Array;
  private readonly outR: Float64Array;
  private readonly outI: Float64Array;

  constructor(readonly n: number) {
    if (n % 2 !== 0) throw new Error('実数の逆 FFT の長さは偶数にする');
    this.fft = new ComplexFFT(n);
    this.fullR = new Float64Array(n);
    this.fullI = new Float64Array(n);
    this.outR = new Float64Array(n);
    this.outI = new Float64Array(n);
  }

  /** re、im は n / 2 + 1 個の周波数のビン。結果を out（n 個）に書く */
  transform(re: Float64Array, im: Float64Array, out: Float64Array | Float32Array): void {
    const n = this.n;
    const half = n / 2;
    for (let k = 0; k <= half; k += 1) {
      this.fullR[k] = re[k];
      this.fullI[k] = im[k];
    }
    // 端のビンは実数として扱う（irfft と同じ）
    this.fullI[0] = 0;
    this.fullI[half] = 0;
    for (let k = 1; k < half; k += 1) {
      this.fullR[n - k] = re[k];
      this.fullI[n - k] = -im[k];
    }
    this.fft.transform(this.fullR, this.fullI, this.outR, this.outI, true);
    for (let i = 0; i < n; i += 1) out[i] = this.outR[i] / n;
  }
}
