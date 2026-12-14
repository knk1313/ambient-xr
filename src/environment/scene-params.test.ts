import { describe, expect, it } from 'vitest';
import { sunPosition, toSceneParams, windFor, writeSunDirection } from './scene-params.js';
import { env, luminance } from './test-helpers.js';

describe('風景のパラメーター', () => {
  it('太陽は 6時に東の地平線、12時に南の最も高い位置、18時に西の地平線にある', () => {
    expect(sunPosition(6)).toMatchObject({ azimuthDeg: 90 });
    expect(sunPosition(6).elevationDeg).toBeCloseTo(0);
    expect(sunPosition(12).azimuthDeg).toBeCloseTo(180);
    expect(sunPosition(12).elevationDeg).toBeCloseTo(60);
    expect(sunPosition(18).azimuthDeg).toBeCloseTo(270);
    expect(sunPosition(0).elevationDeg).toBeLessThan(0);
  });

  it('太陽の向きのベクトルは、sunPosition の方位と高度に合う', () => {
    const out = [0, 0, 0];
    for (const hour of [6, 9, 12, 15, 18, 23]) {
      writeSunDirection(hour, out);
      const { azimuthDeg, elevationDeg } = sunPosition(hour);
      expect(Math.hypot(out[0], out[1], out[2])).toBeCloseTo(1);
      expect((Math.asin(out[1]) * 180) / Math.PI).toBeCloseTo(elevationDeg);
      expect((((Math.atan2(out[0], -out[2]) * 180) / Math.PI + 360) % 360)).toBeCloseTo(azimuthDeg % 360);
    }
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
