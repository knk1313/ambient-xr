import { describe, expect, it } from 'vitest';
import { sampleNumber } from './keyframes.js';

describe('時刻のキーフレーム', () => {
  it('キーフレームの間を補間し、24時を0時につなぐ', () => {
    const frames = [
      [0, 0],
      [12, 1],
    ] as const;
    expect(sampleNumber(frames, 6)).toBeCloseTo(0.5);
    expect(sampleNumber(frames, 18)).toBeCloseTo(0.5);
    expect(sampleNumber(frames, 23.99)).toBeCloseTo(0, 2);
  });
});
