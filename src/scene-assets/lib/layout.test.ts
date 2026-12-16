import { describe, expect, it } from 'vitest';
import { SEA_LEVEL, SHORE_X, STREAM, streamZ, waterSurface } from './layout.js';

describe('水面の位置', () => {
  it('森では小川の上だけに水面がある', () => {
    expect(waterSurface('forest', 0, streamZ(0))).toBe(STREAM.waterY);
    expect(waterSurface('forest', 0, 0)).toBeNull();
  });

  it('海辺では波打ち際より海側に水面がある', () => {
    expect(waterSurface('coast', SHORE_X - 1, 0)).toBe(SEA_LEVEL);
    expect(waterSurface('coast', 0, 0)).toBeNull();
  });
});
