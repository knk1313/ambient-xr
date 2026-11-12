import { describe, expect, it } from 'vitest';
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

  it('雲が多いほど、太陽の光が弱くなる', () => {
    const clear = toSceneParams(env({ weather: 'clear' }));
    const cloudy = toSceneParams(env({ weather: 'cloudy', intensity: 1 }));
    expect(cloudy.cloudCover).toBeGreaterThan(clear.cloudCover);
    expect(cloudy.sun.intensity).toBeLessThan(clear.sun.intensity);
  });

  it('霧は晴れより濃く、強さで濃くなる', () => {
    const clear = toSceneParams(env({ weather: 'clear' }));
    const thin = toSceneParams(env({ weather: 'fog', intensity: 0 }));
    const thick = toSceneParams(env({ weather: 'fog', intensity: 1 }));
    expect(thin.fogDensity).toBeGreaterThan(clear.fogDensity);
    expect(thick.fogDensity).toBeGreaterThan(thin.fogDensity);
  });

  it('雨と雪だけが降り、量は強さに合う', () => {
    expect(toSceneParams(env({ weather: 'rain', intensity: 0.7 })).precipitation).toEqual({
      kind: 'rain',
      amount: 0.7,
    });
    expect(toSceneParams(env({ weather: 'snow', intensity: 0.3 })).precipitation).toEqual({
      kind: 'snow',
      amount: 0.3,
    });
    expect(toSceneParams(env({ weather: 'fog', intensity: 1 })).precipitation.kind).toBe('none');
  });

  it('風は、山の上と海辺で強く、雨で強くなる', () => {
    expect(windFor(env({ place: 'mountain' }))).toBeGreaterThan(windFor(env({ place: 'forest' })));
    expect(windFor(env({ place: 'coast' }))).toBeGreaterThan(windFor(env({ place: 'river' })));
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

  it('雪の日は虫が鳴かない', () => {
    expect(toSoundscapeParams(env({ hour: 22, weather: 'snow', intensity: 0.5 })).insects).toBe(0);
  });

  it('波は海辺だけで鳴る', () => {
    for (const place of PLACES) {
      const { waves } = toSoundscapeParams(env({ place }));
      if (place === 'coast') expect(waves).toBeGreaterThan(0);
      else expect(waves).toBe(0);
    }
  });
});
