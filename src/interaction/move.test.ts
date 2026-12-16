import { describe, expect, it } from 'vitest';
import { SHORE_X } from '../scene-assets/lib/layout.js';
import { clampToArea, MOVE, moveStep, stickInput } from './move.js';

describe('スティックで歩く', () => {
  it('小さな入力は無視し、いっぱいに倒すと大きさ 1 になる', () => {
    expect(stickInput(0.1, 0.05)).toEqual([0, 0]);
    const [x, y] = stickInput(0, -1);
    expect(x).toBeCloseTo(0);
    expect(y).toBeCloseTo(-1);
    const [dx, dy] = stickInput(1, 1);
    expect(Math.hypot(dx, dy)).toBeCloseTo(1);
  });

  it('前に倒すと、頭の向いている方向へ進む', () => {
    // 北（-Z）を向いて、スティックを奥（y が負）へ倒す
    const [dx, dz] = moveStep(0, -1, 0, -1, 1);
    expect(dx).toBeCloseTo(0);
    expect(dz).toBeCloseTo(-MOVE.speed);
    // 東（+X）を向いているときは東へ
    const [ex, ez] = moveStep(0, -1, 1, 0, 0.5);
    expect(ex).toBeCloseTo(MOVE.speed / 2);
    expect(ez).toBeCloseTo(0);
  });

  it('横に倒すと、向きを変えずに横へ動く。右は向いている方向の右', () => {
    // 北を向いて右へ倒すと東（+X）へ
    const [dx, dz] = moveStep(1, 0, 0, -1, 1);
    expect(dx).toBeCloseTo(MOVE.speed);
    expect(dz).toBeCloseTo(0);
    // 東を向いて右へ倒すと南（+Z）へ
    const [ex, ez] = moveStep(1, 0, 1, 0, 1);
    expect(ex).toBeCloseTo(0);
    expect(ez).toBeCloseTo(MOVE.speed);
  });

  it('手前に倒すと後ろへ下がる', () => {
    const [, dz] = moveStep(0, 1, 0, -1, 1);
    expect(dz).toBeCloseTo(MOVE.speed);
  });

  it('歩ける範囲の外と、海の中へは出ない', () => {
    const [x, z] = clampToArea('forest', 100, 0);
    expect(Math.hypot(x, z)).toBeCloseTo(MOVE.maxRadius);
    expect(clampToArea('coast', SHORE_X - 10, 0)[0]).toBeCloseTo(SHORE_X - MOVE.seaMargin);
    expect(clampToArea('forest', SHORE_X - 10, 0)[0]).toBeCloseTo(SHORE_X - 10);
  });
});
