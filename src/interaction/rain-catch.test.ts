import { describe, expect, it } from 'vitest';
import { hitsThisFrame, RAIN_CATCH } from './rain-catch.js';

/** 72fps で seconds 秒動かしたときに、手に当たる粒の合計 */
function totalHits(amount: number, handHeight: number, seconds: number): number {
  let carry = 0;
  let total = 0;
  const frames = Math.round(seconds * 72);
  for (let i = 0; i < frames; i += 1) {
    const [hits, next] = hitsThisFrame(amount, handHeight, 1 / 72, carry, (i * 0.618) % 1);
    total += hits;
    carry = next;
  }
  return total;
}

describe('雨を手で受ける', () => {
  it('雨の量が 1 なら、1秒に maxHitsPerSecond 粒ほど当たる', () => {
    const perSecond = totalHits(1, 1.2, 10) / 10;
    expect(perSecond).toBeGreaterThan(RAIN_CATCH.maxHitsPerSecond * 0.9);
    expect(perSecond).toBeLessThan(RAIN_CATCH.maxHitsPerSecond * 1.1);
  });

  it('雨が弱いほど当たる粒は少なく、晴れなら当たらない', () => {
    expect(totalHits(0.2, 1.2, 10)).toBeLessThan(totalHits(1, 1.2, 10));
    expect(totalHits(0, 1.2, 10)).toBe(0);
  });

  it('手を低く下ろしているときは当たらない', () => {
    expect(totalHits(1, 0.3, 10)).toBe(0);
  });
});
