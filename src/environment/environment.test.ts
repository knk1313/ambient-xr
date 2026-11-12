import { describe, expect, it } from 'vitest';
import { environmentAt, hourAt, rainIntensityAt } from './clock.js';
import { RAIN_INTENSITY } from './config.js';
import { sampleNumber } from './keyframes.js';
import { sunPosition, toSceneParams, windFor } from './scene-params.js';
import { SOUNDS, toSoundscapeParams } from './soundscape-params.js';
import {
  type EnvironmentState,
  normalizeState,
  periodForHour,
  PLACES,
  WEATHERS,
} from './state.js';

const env = (overrides: Partial<EnvironmentState>): EnvironmentState => ({
  place: 'forest',
  hour: 12,
  weather: 'clear',
  intensity: 0,
  ...overrides,
});

const luminance = ([r, g, b]: readonly [number, number, number]) =>
  0.2126 * r + 0.7152 * g + 0.0722 * b;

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

describe('風景のパラメーター', () => {
  it('太陽は 6時に東の地平線、12時に南の最も高い位置、18時に西の地平線にある', () => {
    expect(sunPosition(6)).toMatchObject({ azimuthDeg: 90 });
    expect(sunPosition(6).elevationDeg).toBeCloseTo(0);
    expect(sunPosition(12).azimuthDeg).toBeCloseTo(180);
    expect(sunPosition(12).elevationDeg).toBeCloseTo(60);
    expect(sunPosition(18).azimuthDeg).toBeCloseTo(270);
    expect(sunPosition(0).elevationDeg).toBeLessThan(0);
  });

  it('夜は空が暗く、太陽の光がなく、月の光がある', () => {
    const noon = toSceneParams(env({ hour: 12 }));
    const night = toSceneParams(env({ hour: 0 }));
    expect(luminance(night.sky.zenith)).toBeLessThan(luminance(noon.sky.zenith));
    expect(night.sun.intensity).toBe(0);
    expect(night.moon.intensity).toBeGreaterThan(0);
    expect(night.ambientIntensity).toBeLessThan(noon.ambientIntensity);
  });

  it('雨の日は雲が多く、太陽の光が弱く、霧が濃い', () => {
    const clear = toSceneParams(env({ weather: 'clear' }));
    const rain = toSceneParams(env({ weather: 'rain', intensity: 1 }));
    expect(rain.cloudCover).toBeGreaterThan(clear.cloudCover);
    expect(rain.sun.intensity).toBeLessThan(clear.sun.intensity);
    expect(rain.fogDensity).toBeGreaterThan(clear.fogDensity);
  });

  it('雨だけが降り、量は強さに合う', () => {
    expect(toSceneParams(env({ weather: 'rain', intensity: 0.7 })).precipitation).toEqual({
      kind: 'rain',
      amount: 0.7,
    });
    expect(toSceneParams(env({ weather: 'clear' })).precipitation).toEqual({
      kind: 'none',
      amount: 0,
    });
  });

  it('風は、海辺で森より強く、雨で強くなる', () => {
    expect(windFor(env({ place: 'coast' }))).toBeGreaterThan(windFor(env({ place: 'forest' })));
    expect(windFor(env({ weather: 'rain', intensity: 1 }))).toBeGreaterThan(windFor(env({})));
  });
});

describe('自然音のパラメーター', () => {
  it('どの組み合わせでも、音量は 0〜1 に収まる', () => {
    for (const place of PLACES) {
      for (const weather of WEATHERS) {
        for (let hour = 0; hour < 24; hour += 0.5) {
          for (const intensity of [0, 0.5, 1]) {
            const params = toSoundscapeParams({ place, hour, weather, intensity });
            for (const sound of SOUNDS) {
              expect(params[sound]).toBeGreaterThanOrEqual(0);
              expect(params[sound]).toBeLessThanOrEqual(1);
            }
          }
        }
      }
    }
  });

  it('雨の夜の森：雨が鳴り、虫は強い雨で静かになり、鳥は鳴かない', () => {
    const light = toSoundscapeParams(env({ hour: 22, weather: 'rain', intensity: 0.2 }));
    const heavy = toSoundscapeParams(env({ hour: 22, weather: 'rain', intensity: 1 }));
    expect(heavy.rain).toBeGreaterThan(light.rain);
    expect(heavy.insects).toBeLessThan(light.insects);
    expect(heavy.insects).toBe(0);
    expect(heavy.birds).toBe(0);
    expect(heavy.stream).toBeGreaterThan(0);
    expect(heavy.waves).toBe(0);
  });

  it('晴れた夕方の海辺：波と風が鳴り、雨と川は鳴らない', () => {
    const params = toSoundscapeParams(env({ place: 'coast', hour: 17.5 }));
    expect(params.waves).toBeGreaterThan(0.5);
    expect(params.wind).toBeGreaterThan(0);
    expect(params.rain).toBe(0);
    expect(params.stream).toBe(0);
  });

  it('晴れた朝の森では鳥がよく鳴き、昼より多い', () => {
    const dawn = toSoundscapeParams(env({ hour: 6.5 }));
    const noon = toSoundscapeParams(env({ hour: 12 }));
    expect(dawn.birds).toBeCloseTo(1);
    expect(dawn.birds).toBeGreaterThan(noon.birds);
  });

  it('波は海辺だけ、川は森だけで鳴る', () => {
    const forest = toSoundscapeParams(env({ place: 'forest' }));
    const coast = toSoundscapeParams(env({ place: 'coast' }));
    expect(forest.waves).toBe(0);
    expect(coast.waves).toBeGreaterThan(0);
    expect(forest.stream).toBeGreaterThan(0);
    expect(coast.stream).toBe(0);
  });
});
