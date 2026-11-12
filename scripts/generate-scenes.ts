/**
 * 森と海辺のシーン JSON の、木・茂み・岩の初期配置を作る（Issue #9、#10）。
 * 乱数のシードが固定なので、何度実行しても同じ配置になる。
 *
 * 実行：node scripts/generate-scenes.ts
 *
 * エディターでシーンを手で直した後に実行すると、その変更は上書きされて消える。
 */
import { writeFileSync } from 'node:fs';
import {
  beachHeight,
  forestHeight,
  SHORE_X,
  STREAM,
  streamZ,
} from '../src/scene-assets/lib/layout.ts';

type Vec3 = [number, number, number];
interface Placed { position: Vec3; rotationDeg: Vec3; scale: number }

function makeRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r2 = (v: number) => Math.round(v * 100) / 100;

/** 決めた範囲に、互いの間隔を空けて count 個を置く。置けない場所は ok で弾く */
function scatter(opts: {
  seed: number; count: number; minR: number; maxR: number; spacing: number;
  ok: (x: number, z: number) => boolean; height: (x: number, z: number) => number;
  scale: [number, number]; taken: [number, number, number][];
}): Placed[] {
  const rand = makeRandom(opts.seed);
  const out: Placed[] = [];
  for (let tries = 0; out.length < opts.count && tries < opts.count * 400; tries += 1) {
    const r = opts.minR + (opts.maxR - opts.minR) * Math.sqrt(rand());
    const a = rand() * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (!opts.ok(x, z)) continue;
    if (opts.taken.some(([tx, tz, s]) => Math.hypot(tx - x, tz - z) < Math.max(s, opts.spacing))) continue;
    opts.taken.push([x, z, opts.spacing]);
    const s = opts.scale[0] + (opts.scale[1] - opts.scale[0]) * rand();
    out.push({ position: [r2(x), r2(opts.height(x, z)), r2(z)], rotationDeg: [0, r2(rand() * 360), 0], scale: r2(s) });
  }
  return out;
}

const prefab = (id: string, asset: string) => ({ id, root: { id: `${id}-root`, content: { type: 'asset', asset } } });
const pattern = (id: string, prefabId: string, items: Placed[]) => ({
  id, name: id, content: { type: 'pattern', prefab: prefabId, distribution: { type: 'explicit', transforms: items } },
});
const assetNode = (id: string, asset: string) => ({ id, name: id, content: { type: 'asset', asset }, transform: { position: [0, 0, 0] } });

/** 空と環境光の初期値。実行時は AtmosphereSystem が時刻と天気で書き換える */
const environment = {
  'com.iwsdk.components.DomeGradient': { sky: [0.25, 0.5, 0.9, 1], equator: [0.7, 0.82, 0.95, 1], ground: [0.245, 0.287, 0.3325, 1], intensity: 1 },
  'com.iwsdk.components.IBLGradient': { sky: [0.475, 0.66, 0.925, 1], equator: [0.7, 0.82, 0.95, 1], ground: [0.245, 0.287, 0.3325, 1], intensity: 0.72 },
};
const scene = (prefabs: object[], nodes: object[], target: Vec3) => ({
  version: 'iwsdk.scene.v1', units: 'meters', components: environment, resources: { prefabs },
  nodes,
  authoring: { views: [{ id: 'hero', role: 'hero', projection: 'perspective', position: [0, 1.6, 0], target, fov: 70 }] },
});

// ---- 森 ----
{
  const clearOfStream = (x: number, z: number, margin: number) =>
    Math.abs(z - streamZ(x)) > STREAM.width / 2 + STREAM.bankWidth + margin;
  const taken: [number, number, number][] = [];
  const pines = scatter({ seed: 101, count: 55, minR: 6, maxR: 65, spacing: 2.6, ok: (x, z) => clearOfStream(x, z, 1.2), height: forestHeight, scale: [0.8, 1.35], taken });
  const broadleaves = scatter({ seed: 202, count: 40, minR: 5.5, maxR: 60, spacing: 3.2, ok: (x, z) => clearOfStream(x, z, 1.2), height: forestHeight, scale: [0.85, 1.3], taken });
  const bushes = scatter({ seed: 303, count: 45, minR: 3.2, maxR: 35, spacing: 1.6, ok: (x, z) => clearOfStream(x, z, 0.3), height: forestHeight, scale: [0.7, 1.4], taken });
  // 岩は小川の岸にも置く
  const rocks = scatter({ seed: 404, count: 16, minR: 3.5, maxR: 30, spacing: 2, ok: (x, z) => Math.abs(z - streamZ(x)) > STREAM.width / 2 + 0.2, height: forestHeight, scale: [0.35, 1.0], taken });
  const doc = scene(
    [prefab('pine', 'pine-tree'), prefab('broadleaf', 'broadleaf-tree'), prefab('bush', 'bush'), prefab('rock', 'rock')],
    [
      assetNode('forest-floor', 'forest-floor'),
      assetNode('forest-stream', 'forest-stream'),
      pattern('pines', 'pine', pines),
      pattern('broadleaves', 'broadleaf', broadleaves),
      pattern('bushes', 'bush', bushes),
      pattern('rocks', 'rock', rocks),
    ],
    [0, 1.2, -10],
  );
  writeFileSync('public/scenes/forest.iwsdk.scene.json', `${JSON.stringify(doc, null, 2)}\n`);
  console.log('forest', { pines: pines.length, broadleaves: broadleaves.length, bushes: bushes.length, rocks: rocks.length });
}

// ---- 海辺 ----
{
  const taken: [number, number, number][] = [];
  const shoreRocks = scatter({ seed: 505, count: 9, minR: 6, maxR: 45, spacing: 3, ok: (x, z) => x > SHORE_X - 3 && x < SHORE_X + 3 && Math.abs(z) > 2, height: beachHeight, scale: [0.5, 1.4], taken });
  const dunePines = scatter({ seed: 606, count: 30, minR: 22, maxR: 75, spacing: 4, ok: (x) => x > 20, height: beachHeight, scale: [0.8, 1.2], taken });
  const duneBushes = scatter({ seed: 707, count: 30, minR: 12, maxR: 50, spacing: 2, ok: (x) => x > 12, height: beachHeight, scale: [0.6, 1.2], taken });
  const doc = scene(
    [prefab('rock', 'rock'), prefab('pine', 'pine-tree'), prefab('bush', 'bush')],
    [
      assetNode('beach', 'beach'),
      assetNode('sea', 'sea'),
      pattern('shore-rocks', 'rock', shoreRocks),
      pattern('dune-pines', 'pine', dunePines),
      pattern('dune-bushes', 'bush', duneBushes),
    ],
    [-20, 0.6, 0],
  );
  writeFileSync('public/scenes/coast.iwsdk.scene.json', `${JSON.stringify(doc, null, 2)}\n`);
  console.log('coast', { shoreRocks: shoreRocks.length, dunePines: dunePines.length, duneBushes: duneBushes.length });
}
