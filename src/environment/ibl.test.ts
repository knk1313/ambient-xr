import { describe, expect, it } from 'vitest';
import { iblChanged, iblValues } from './ibl.js';
import { toSceneParams } from './scene-params.js';
import { env } from './test-helpers.js';

describe('環境光の作り直し', () => {
  it('前に作っていなければ、作り直す', () => {
    expect(iblChanged(null, iblValues(toSceneParams(env({}))))).toBe(true);
  });

  it('昼の数分の変化では作り直さない', () => {
    const a = iblValues(toSceneParams(env({ hour: 12 })));
    const b = iblValues(toSceneParams(env({ hour: 12.05 })));
    expect(iblChanged(a, b)).toBe(false);
  });

  it('昼から夕方、晴れから雨のように目に見えて変わったら作り直す', () => {
    const noon = iblValues(toSceneParams(env({ hour: 12 })));
    expect(iblChanged(noon, iblValues(toSceneParams(env({ hour: 18 }))))).toBe(true);
    expect(iblChanged(noon, iblValues(toSceneParams(env({ weather: 'rain', intensity: 1 }))))).toBe(true);
  });

  it('空の色は天頂と地平線の中間、地面は地平線を暗くした色にする', () => {
    const p = toSceneParams(env({ hour: 17.5 }));
    const v = iblValues(p);
    expect(v.sky[0]).toBeCloseTo((p.sky.zenith[0] + p.sky.horizon[0]) / 2);
    expect(v.ground[0]).toBeLessThan(p.sky.horizon[0]);
  });
});
