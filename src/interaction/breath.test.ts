import { describe, expect, it } from 'vitest';
import { BREATH, type BreathState, breathStep } from './breath.js';

const run = (s: BreathState, present: boolean, speed: number, seconds: number) => {
  let g = 0;
  for (let t = 0; t < seconds; t += 0.05) g = breathStep(s, present, speed, 0.05);
  return g;
};

describe('呼吸に合わせる', () => {
  it('手を動かさなければ強さは 0 のまま', () => {
    const s: BreathState = { raw: 0, gust: 0 };
    expect(run(s, true, 0, 5)).toBeCloseTo(0);
  });

  it('両手をゆっくり上げると強まり、下ろすと静まる', () => {
    const s: BreathState = { raw: 0, gust: 0 };
    // 3秒かけて fullRaise だけ上げる
    const up = run(s, true, BREATH.fullRaise / 3, 3);
    expect(up).toBeGreaterThan(0.6);
    const down = run(s, true, -BREATH.fullRaise / 3, 3.5);
    expect(down).toBeLessThan(0.1);
  });

  it('速い動きでは強めない', () => {
    const s: BreathState = { raw: 0, gust: 0 };
    expect(run(s, true, 2, 0.5)).toBeLessThan(0.05);
  });

  it('手が見えなくなると、静まる', () => {
    const s: BreathState = { raw: 0.8, gust: 0.8 };
    expect(run(s, false, 0, 4)).toBeLessThan(0.05);
  });
});
