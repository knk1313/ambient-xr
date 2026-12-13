import { Vector3 } from '@iwsdk/core';
import { describe, expect, it } from 'vitest';
import { createBroadleafTree, createBush, createPineTree, createRock } from './forest.scene-asset.js';
import { coniferTier, leafClump, tube } from './lib/plant-kit.js';
import { makeRandom } from '../lib/random.js';
import { createBeach, createForestFloor } from './terrain.scene-asset.js';
import type { BufferGeometry } from '@iwsdk/core';

const models = { pine: createPineTree, broadleaf: createBroadleafTree, bush: createBush, rock: createRock };
/** 1つあたりの三角形の上限。シーンに数十本くり返し置くため、Quest で 72fps を保てる数にとどめる */
const BUDGET: Record<keyof typeof models, number> = { pine: 3000, broadleaf: 6000, bush: 2000, rock: 2000 };

describe('木・茂み・岩の形', () => {
  for (const [name, create] of Object.entries(models) as [keyof typeof models, () => ReturnType<typeof createRock>][]) {
    it(`${name}：三角形が上限以内で、模様の属性が頂点の数とそろう`, () => {
      const g = create().geometry;
      const count = g.getAttribute('position').count;
      expect(count / 3).toBeLessThanOrEqual(BUDGET[name]);
      for (const attr of ['normal', 'color', 'detailUv', 'detailMask']) expect(g.getAttribute(attr).count).toBe(count);
    });

  }

  it('同じ関数からは、いつも同じ形ができる（アプリとエディターで2回評価されるため）', () => {
    const a = createPineTree().geometry.getAttribute('position').array;
    const b = createPineTree().geometry.getAttribute('position').array;
    expect(Array.from(a)).toEqual(Array.from(b));
  });

  it('地面は上を向き、模様の属性を持つ', () => {
    for (const g of [createForestFloor().geometry, createBeach().geometry]) {
      const normals = g.getAttribute('normal');
      let up = 0;
      for (let i = 0; i < normals.count; i += 1) if (normals.getY(i) > 0) up += 1;
      expect(up).toBe(normals.count);
      expect(g.getAttribute('detailMask').count).toBe(normals.count);
    }
  });
});

/** 三角形ごとの、頂点の順から決まる表の向きが、expected（重心から見た外側）とそろう割合 */
function facingRatio(g: BufferGeometry, expected: (centroid: Vector3) => Vector3): number {
  const pos = g.getAttribute('position');
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  let ok = 0;
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    const n = new Vector3().subVectors(c, b).cross(new Vector3().subVectors(a, b));
    if (n.dot(expected(a.clone().add(b).add(c).divideScalar(3))) > 0) ok += 1;
  }
  return ok / (pos.count / 3);
}

describe('形の部品の面の向き（表の面だけを描くため、裏返った面は見えなくなる）', () => {
  it('管（幹、枝）の面は、中心線から外を向く', () => {
    const g = tube([new Vector3(0, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 2, 0)], [0.3, 0.2, 0.1], 8);
    expect(facingRatio(g, (p) => new Vector3(p.x, 0, p.z))).toBe(1);
  });

  it('針葉樹の枝の段は、上の面が上を、下の面が下を向く', () => {
    const g = coniferTier({ top: 2, height: 0.8, radius: 1.5, points: 9, rotation: 0, rand: makeRandom(1) });
    const pos = g.getAttribute('position');
    // 断面は6つの輪で5つの帯。前の3つが上の面、後の2つが下の面
    const half = (pos.count * 3) / 5;
    const top = new Vector3();
    let ok = 0;
    for (let i = 0; i < pos.count; i += 3) {
      const a = new Vector3().fromBufferAttribute(pos, i);
      const b = new Vector3().fromBufferAttribute(pos, i + 1);
      const c = new Vector3().fromBufferAttribute(pos, i + 2);
      top.subVectors(c, b).cross(new Vector3().subVectors(a, b));
      if (i < half ? top.y > 0 : top.y < 0) ok += 1;
    }
    expect(ok / (pos.count / 3)).toBe(1);
  });

  it('葉のかたまりと岩は、中心から外を向く', () => {
    expect(facingRatio(leafClump(1, 2, makeRandom(2), 3), (p) => p)).toBeGreaterThan(0.97);
    const rock = createRock().geometry;
    rock.computeBoundingBox();
    const center = rock.boundingBox!.getCenter(new Vector3());
    expect(facingRatio(rock, (p) => p.clone().sub(center))).toBeGreaterThan(0.95);
  });
});
