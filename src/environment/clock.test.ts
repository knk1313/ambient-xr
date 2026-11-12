import { describe, expect, it } from 'vitest';
import { environmentAt, hourAt, rainIntensityAt } from './clock.js';
import { RAIN_INTENSITY } from './config.js';

describe('時刻の進み方', () => {
  it('12時から始まり、現実の1分で1時間進む', () => {
    expect(hourAt(0)).toBe(12);
    expect(hourAt(60)).toBe(13);
    expect(hourAt(90)).toBe(13.5);
  });

  it('24時で0時に戻り、24分で一日が一周する', () => {
    expect(hourAt(12 * 60)).toBe(0);
    expect(hourAt(24 * 60)).toBe(12);
  });
});

describe('雨の強さのゆらぎ', () => {
  const samples = (seed: number) =>
    Array.from({ length: 600 }, (_, i) => rainIntensityAt(i, seed));

  it('いつも決めた範囲に収まる', () => {
    for (const v of samples(1)) {
      expect(v).toBeGreaterThanOrEqual(RAIN_INTENSITY.min);
      expect(v).toBeLessThanOrEqual(RAIN_INTENSITY.max);
    }
  });

  it('10分の間に、小雨と本降りの両方が出る', () => {
    const values = samples(1);
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.3);
  });

  it('急に飛ばず、1秒あたりの変化は小さい', () => {
    const values = samples(1);
    for (let i = 1; i < values.length; i += 1) {
      expect(Math.abs(values[i] - values[i - 1])).toBeLessThan(0.1);
    }
  });

  it('同じシードなら同じ値になり、違うシードなら違う値になる', () => {
    expect(rainIntensityAt(123.4, 7)).toBe(rainIntensityAt(123.4, 7));
    expect(samples(1)).not.toEqual(samples(2));
  });
});

describe('利用者の選択から環境を組み立てる', () => {
  it('選んだ場所と天気に、経過時間の時刻と雨の強さを足す', () => {
    const state = environmentAt({ place: 'coast', weather: 'rain' }, 120, 1);
    expect(state).toMatchObject({ place: 'coast', weather: 'rain', hour: 14 });
    expect(state.intensity).toBe(rainIntensityAt(120, 1));
  });

  it('晴れのときは強さを 0 にする', () => {
    expect(environmentAt({ place: 'forest', weather: 'clear' }, 120, 1).intensity).toBe(0);
  });
});
