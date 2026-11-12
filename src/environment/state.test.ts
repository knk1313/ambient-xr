import { describe, expect, it } from 'vitest';
import { normalizeState, periodForHour } from './state.js';
import { env } from './test-helpers.js';

describe('入力の正規化', () => {
  it('時刻を 0 以上 24 未満に回す', () => {
    expect(normalizeState(env({ hour: 24 })).hour).toBe(0);
    expect(normalizeState(env({ hour: -1 })).hour).toBe(23);
    expect(normalizeState(env({ hour: 25.5 })).hour).toBe(1.5);
  });

  it('強さを 0〜1 に収め、晴れの強さは 0 にする', () => {
    expect(normalizeState(env({ weather: 'rain', intensity: 2 })).intensity).toBe(1);
    expect(normalizeState(env({ weather: 'rain', intensity: -1 })).intensity).toBe(0);
    expect(normalizeState(env({ weather: 'clear', intensity: 0.8 })).intensity).toBe(0);
  });

  it('時刻から時間帯を求める', () => {
    expect(periodForHour(4.99)).toBe('night');
    expect(periodForHour(5)).toBe('morning');
    expect(periodForHour(10)).toBe('day');
    expect(periodForHour(16)).toBe('evening');
    expect(periodForHour(19)).toBe('night');
    expect(periodForHour(23.5)).toBe('night');
  });
});
