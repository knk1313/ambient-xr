import { describe, expect, it } from 'vitest';
import { HAND_TOUCH, touchesGrass, waterTouch, type WaterTouchState } from './hand-touch.js';

describe('手で水に触れる', () => {
  it('水に入った瞬間、動いたとき、出たときに出来事を返す', () => {
    const s: WaterTouchState = { inWater: false, lastX: 0, lastZ: 0 };
    expect(waterTouch(s, 0, 0.5, 0, -0.2)).toBeNull();
    expect(waterTouch(s, 0, -0.25, 0, -0.2)).toBe('enter');
    expect(waterTouch(s, 0.02, -0.25, 0, -0.2)).toBeNull();
    expect(waterTouch(s, HAND_TOUCH.rippleSpacing + 0.01, -0.25, 0, -0.2)).toBe('move');
    expect(waterTouch(s, 0.1, 0, 0, -0.2)).toBe('exit');
    expect(waterTouch(s, 0.1, 0, 0, -0.2)).toBeNull();
  });

  it('水のない所では、低くても水に入らない', () => {
    const s: WaterTouchState = { inWater: false, lastX: 0, lastZ: 0 };
    expect(waterTouch(s, 0, -1, 0, null)).toBeNull();
  });
});

describe('手で草に触れる', () => {
  it('地面の近くで速く動かしたときだけ触れる', () => {
    expect(touchesGrass(0.2, 0, 1)).toBe(true);
    expect(touchesGrass(0.2, 0, 0.1)).toBe(false);
    expect(touchesGrass(1.2, 0, 1)).toBe(false);
  });
});
