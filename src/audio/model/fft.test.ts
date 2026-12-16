import { describe, expect, it } from 'vitest';
import { makeRandom } from '../../lib/random.js';
import { ComplexFFT, RealInverseFFT } from './fft.js';

function naiveDft(re: Float64Array, im: Float64Array, sign: number): [Float64Array, Float64Array] {
  const n = re.length;
  const outR = new Float64Array(n);
  const outI = new Float64Array(n);
  for (let k = 0; k < n; k += 1) {
    for (let t = 0; t < n; t += 1) {
      const a = (sign * 2 * Math.PI * k * t) / n;
      outR[k] += re[t] * Math.cos(a) - im[t] * Math.sin(a);
      outI[k] += re[t] * Math.sin(a) + im[t] * Math.cos(a);
    }
  }
  return [outR, outI];
}

describe('混合基数の FFT', () => {
  for (const n of [1, 2, 6, 12, 30, 960]) {
    it(`長さ ${n} で、素朴な DFT と同じ値になる`, () => {
      const rand = makeRandom(n);
      const re = Float64Array.from({ length: n }, () => rand() - 0.5);
      const im = Float64Array.from({ length: n }, () => rand() - 0.5);
      const fft = new ComplexFFT(n);
      const outR = new Float64Array(n);
      const outI = new Float64Array(n);
      for (const inverse of [false, true]) {
        fft.transform(re, im, outR, outI, inverse);
        const [er, ei] = naiveDft(re, im, inverse ? 1 : -1);
        for (let k = 0; k < n; k += 1) {
          expect(outR[k]).toBeCloseTo(er[k], 9);
          expect(outI[k]).toBeCloseTo(ei[k], 9);
        }
      }
    });
  }

  it('2・3・5 の積でない長さは断る', () => {
    expect(() => new ComplexFFT(14)).toThrow();
  });

  it('実数の逆 FFT は、実数の信号の FFT を元に戻す', () => {
    const n = 960;
    const rand = makeRandom(1);
    const x = Float64Array.from({ length: n }, () => rand() - 0.5);
    const [fr, fi] = naiveDft(x, new Float64Array(n), -1);
    const out = new Float64Array(n);
    new RealInverseFFT(n).transform(fr.subarray(0, n / 2 + 1), fi.subarray(0, n / 2 + 1), out);
    for (let i = 0; i < n; i += 1) expect(out[i]).toBeCloseTo(x[i], 9);
  });
});
