import { describe, expect, it } from 'vitest';
import { RENDER_SCALE, renderScaleFrom } from './render-options.js';

describe('描く解像度の倍率', () => {
  it('指定がなければ 1、指定があればその値', () => {
    expect(renderScaleFrom('')).toBe(RENDER_SCALE.default);
    expect(renderScaleFrom('?render-scale=0.85')).toBe(0.85);
  });

  it('範囲の外や、数でない指定は直す', () => {
    expect(renderScaleFrom('?render-scale=0.1')).toBe(RENDER_SCALE.min);
    expect(renderScaleFrom('?render-scale=3')).toBe(RENDER_SCALE.max);
    expect(renderScaleFrom('?render-scale=abc')).toBe(RENDER_SCALE.default);
  });
});
