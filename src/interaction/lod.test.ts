import { describe, expect, it } from 'vitest';
import { createBroadleafTree, createBush, createPineTree } from '../scene-assets/forest.scene-asset.js';
import { staysNear } from './lod.js';

describe('木の LOD', () => {
  it('境目の前後では、前の側にとどまる', () => {
    expect(staysNear(true, 20.5, 20, 1)).toBe(true);
    expect(staysNear(false, 20.5, 20, 1)).toBe(false);
    expect(staysNear(false, 18.5, 20, 1)).toBe(true);
    expect(staysNear(true, 21.5, 20, 1)).toBe(false);
  });

  it('遠景の形は、近景より三角形が少ない', () => {
    const tris = (m: { geometry: { getAttribute(n: string): { count: number } } }) => m.geometry.getAttribute('position').count / 3;
    for (const make of [createPineTree, createBroadleafTree, createBush]) {
      expect(tris(make(true))).toBeLessThan(tris(make(false)) * 0.75);
    }
  });
});
