import { describe, expect, it } from 'vitest';
import { SOUNDS, toSoundscapeParams } from './soundscape-params.js';
import { PLACES, WEATHERS } from './state.js';
import { env } from './test-helpers.js';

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

  it('雨の夜の森：雨と川が鳴り、波は鳴らない', () => {
    const light = toSoundscapeParams(env({ hour: 22, weather: 'rain', intensity: 0.2 }));
    const heavy = toSoundscapeParams(env({ hour: 22, weather: 'rain', intensity: 1 }));
    expect(heavy.rain).toBeGreaterThan(light.rain);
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

  it('波は海辺だけ、川は森だけで鳴る', () => {
    const forest = toSoundscapeParams(env({ place: 'forest' }));
    const coast = toSoundscapeParams(env({ place: 'coast' }));
    expect(forest.waves).toBe(0);
    expect(coast.waves).toBeGreaterThan(0);
    expect(forest.stream).toBeGreaterThan(0);
    expect(coast.stream).toBe(0);
  });
});
