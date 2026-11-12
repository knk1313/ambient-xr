import { describe, expect, it } from 'vitest';
import { wavePhases } from './wave-phase.js';

describe('水面の波の位相', () => {
  it('位相は、経過時間 × 速さ × 波数 × 倍率を 2π で回した値になる', () => {
    const out = [0, 0, 0];
    wavePhases(1, 2, 3, out);
    expect(out[0]).toBeCloseTo(6 % (Math.PI * 2));
    expect(out[1]).toBeCloseTo((6 * 1.3) % (Math.PI * 2));
    expect(out[2]).toBeCloseTo((6 * 0.8) % (Math.PI * 2));
  });

  it('何日たっても、位相は 0〜2π に収まり、波の形は回す前と同じになる', () => {
    const out = [0, 0, 0];
    const seconds = 3 * 24 * 3600 + 0.123;
    wavePhases(seconds, 2.2, (Math.PI * 2) / 7, out);
    for (const [i, factor] of [1, 1.3, 0.8].entries()) {
      expect(out[i]).toBeGreaterThanOrEqual(0);
      expect(out[i]).toBeLessThan(Math.PI * 2);
      expect(Math.sin(out[i])).toBeCloseTo(Math.sin(seconds * 2.2 * ((Math.PI * 2) / 7) * factor), 6);
    }
  });
});
