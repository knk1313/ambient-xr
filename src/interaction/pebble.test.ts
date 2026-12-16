import { describe, expect, it } from 'vitest';
import { PEBBLE_WATER, skipVelocity } from './pebble.js';

describe('水切り', () => {
  it('速く浅く当たると跳ね、上向きになって少し遅くなる', () => {
    const v = skipVelocity(6, -1.5, 0, 0);
    expect(v).not.toBeNull();
    expect(v?.[1]).toBeGreaterThan(0);
    expect(v?.[0]).toBeCloseTo(6 * PEBBLE_WATER.keep);
  });

  it('遅い、深い角度、上向き、跳ねすぎのときは沈む', () => {
    expect(skipVelocity(1, -0.5, 0, 0)).toBeNull();
    expect(skipVelocity(4, -4, 0, 0)).toBeNull();
    expect(skipVelocity(6, 0.5, 0, 0)).toBeNull();
    expect(skipVelocity(6, -1, 0, PEBBLE_WATER.maxSkips)).toBeNull();
  });

  it('跳ね続けると、いずれ沈む', () => {
    let v: [number, number, number] | null = [8, -1, 0];
    let skips = 0;
    while (v != null && skips < 20) {
      v = skipVelocity(v[0], -Math.abs(v[1]), v[2], skips);
      skips += 1;
    }
    expect(skips).toBeLessThanOrEqual(PEBBLE_WATER.maxSkips + 1);
  });
});
