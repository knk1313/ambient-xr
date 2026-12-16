import { describe, expect, it } from 'vitest';
import { bakeGroundLight, GROUND_AO, groundLight, type Placement } from './ground-ao.js';

describe('地面の陰りを焼く', () => {
  const tree: Placement = { asset: 'broadleaf-tree', x: 0, z: 0, scale: 1 };

  it('何もない所は陰らない', () => {
    expect(groundLight(5, 5, [])).toBe(1);
    expect(groundLight(20, 0, [tree])).toBe(1);
  });

  it('木の根元ほど暗く、離れるほど明るくなる', () => {
    const near = groundLight(0.1, 0, [tree]);
    const mid = groundLight(1.5, 0, [tree]);
    const far = groundLight(4, 0, [tree]);
    expect(near).toBeLessThan(mid);
    expect(mid).toBeLessThan(far);
    expect(near).toBeGreaterThan(0.2);
  });

  it('重なった陰りは掛け合わせる', () => {
    const one = groundLight(1, 0, [tree]);
    const two = groundLight(1, 0, [tree, { ...tree }]);
    expect(two).toBeCloseTo(one * one);
  });

  it('焼いた画素の数と、置き場所の上の暗さ', () => {
    const map = bakeGroundLight([tree]);
    expect(map.length).toBe(GROUND_AO.resolution ** 2);
    const c = GROUND_AO.resolution / 2;
    expect(map[c * GROUND_AO.resolution + c]).toBeLessThan(0.6);
    expect(map[0]).toBe(1);
  });
});
