import { BufferAttribute, BufferGeometry, Color, Mesh, PlaneGeometry, Vector3 } from '@iwsdk/core';
import { makeRandom } from '../lib/random.js';
import { fbm3 } from './lib/noise.js';
import { beachHeight, forestHeight, SEA_LEVEL, SHORE_X, STREAM, streamZ } from './lib/layout.js';
import { mergeParts, namedMesh } from './lib/mesh-kit.js';
import { groundMaterial } from './lib/nature-material.js';
import { grassTufts } from './lib/plant-kit.js';
import { createWaterMaterial } from './lib/water.js';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const tmp = new Color();

/** 地面と草は、焼いた足元の陰りを読む素材で描く */
function onGround(mesh: Mesh): Mesh {
  mesh.material = groundMaterial;
  return mesh;
}

/** 地面の1点の見た目。色と、模様の重み（nature-material.ts の R 樹皮、G 岩と砂、B 葉、A 地面） */
interface GroundLook {
  color: Color;
  mask: [number, number, number, number];
}

/**
 * 平らな格子を、高さの関数と見た目の関数で地形にする。頂点を共有するなめらかな面にし、
 * 色は位置のノイズでまだらに混ぜる。原点が利用者の立つ位置で、xz の範囲は [x0, x1] × [z0, z1]。
 * micro は細かな起伏（m）。木や岩の配置が使う高さの関数（layout.ts）は変えず、見た目だけに足す
 */
function terrain(
  name: string,
  range: { x0: number; x1: number; z0: number; z1: number },
  segments: [number, number],
  height: (x: number, z: number) => number,
  look: (x: number, z: number, y: number, slope: number, out: GroundLook) => void,
  options: { micro: number; uvScale: number; seed: number },
): Mesh {
  const w = range.x1 - range.x0;
  const d = range.z1 - range.z0;
  const g = new PlaneGeometry(w, d, segments[0], segments[1]);
  g.rotateX(-Math.PI / 2);
  g.translate(range.x0 + w / 2, 0, range.z0 + d / 2);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    // 足元（半径4m）は平らなまま残す
    const keep = Math.min(1, Math.hypot(x, z) / 4);
    const micro = (fbm3(x * 0.45, 0, z * 0.45, 3, options.seed) - 0.5) * 2 * options.micro * keep;
    pos.setY(i, height(x, z) + micro);
  }
  g.computeVertexNormals();
  const normals = g.getAttribute('normal');
  const colors = new Float32Array(pos.count * 3);
  const uvs = new Float32Array(pos.count * 2);
  const masks = new Float32Array(pos.count * 4);
  const out: GroundLook = { color: new Color(), mask: [0, 0, 0, 1] };
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    look(x, z, pos.getY(i), 1 - normals.getY(i), out);
    out.color.toArray(colors, i * 3);
    uvs[i * 2] = x / options.uvScale;
    uvs[i * 2 + 1] = z / options.uvScale;
    masks.set(out.mask, i * 4);
  }
  g.setAttribute('color', new BufferAttribute(colors, 3));
  g.setAttribute('detailUv', new BufferAttribute(uvs, 2));
  g.setAttribute('detailMask', new BufferAttribute(masks, 4));
  g.deleteAttribute('uv');
  return onGround(namedMesh(name, g));
}

/** 森の地面。ゆるい起伏があり、北の小川の部分がくぼむ。半径約90m。苔、落ち葉、岸の泥をまだらに混ぜる */
export function createForestFloor(): Mesh {
  const floor = terrain(
    'ForestFloor',
    { x0: -90, x1: 90, z0: -90, z1: 90 },
    [160, 160],
    forestHeight,
    (x, z, y, slope, out) => {
      const patch = fbm3(x * 0.08, 0, z * 0.08, 4, 73);
      const mid = fbm3(x * 0.23, 0, z * 0.23, 3, 83);
      const fine = fbm3(x * 0.5, 0, z * 0.5, 3, 79);
      out.color.setHex(0x3a5229);
      // 落ち葉の溜まった茶色い所と、湿って暗い苔の所
      out.color.lerp(tmp.setHex(0x5a4630), smooth(0.5, 0.68, patch) * 0.85);
      out.color.lerp(tmp.setHex(0x24381d), smooth(0.42, 0.22, patch) * 0.85);
      // 日の当たる所の、乾いて黄ばんだ草
      out.color.lerp(tmp.setHex(0x6b7440), smooth(0.55, 0.8, mid) * 0.6);
      out.color.lerp(tmp.setHex(0x50693a), smooth(0.45, 0.75, fine) * 0.35);
      // 小川の岸は泥と砂利。水際ほど濡れて暗い
      const fromStream = Math.abs(z - streamZ(x));
      const bank = smooth(STREAM.width / 2 + STREAM.bankWidth + 0.6, STREAM.width / 2 + 0.3, fromStream);
      out.color.lerp(tmp.setHex(0x57503f), bank);
      out.color.lerp(tmp.setHex(0x34302a), smooth(-0.2, -0.42, y) * 0.8);
      out.color.multiplyScalar(1 - slope * 0.6);
      out.mask[0] = 0;
      out.mask[1] = bank;
      out.mask[2] = 0;
      out.mask[3] = 1 - bank;
    },
    { micro: 0.07, uvScale: 1.6, seed: 71 },
  );
  floor.add(createGrass());
  return floor;
}

/** 草を生やす範囲の半径（m）と、房の数。遠くは霧と地面の模様に任せ、立つ位置の周りだけに生やす */
const GRASS = { radius: 13, tufts: 7000, height: 0.3 } as const;

/**
 * 森の地面に生やす草。落ち葉の溜まった所と小川の中には生やさず、日の当たる所ほど高く黄ばませる。
 * 葉の素材なので、風で揺れ、雨で濡れる
 */
function createGrass(): Mesh {
  const rand = makeRandom(181);
  const bases: Vector3[] = [];
  while (bases.length < GRASS.tufts) {
    const r = GRASS.radius * Math.sqrt(rand());
    const a = rand() * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (Math.abs(z - streamZ(x)) < STREAM.width / 2 + 0.35) continue;
    // 範囲の外側ほどまばらにして、草の生えている所の境目をぼかす
    if (rand() < smooth(GRASS.radius * 0.55, GRASS.radius, r)) continue;
    // 落ち葉の溜まった所（地面の色と同じノイズ）には少なくする
    const litter = smooth(0.5, 0.68, fbm3(x * 0.08, 0, z * 0.08, 4, 73));
    if (rand() < litter * 0.85) continue;
    bases.push(new Vector3(x, forestHeight(x, z) - 0.04, z));
  }
  const mesh = onGround(namedMesh(
    'Grass',
    mergeParts([
      {
        geometry: grassTufts(bases, GRASS.height, rand),
        color: 0x4a6a30,
        detail: 'foliage',
        uv: 'xz',
        uvScale: 0.3,
        shade: 0.25,
        tint: (p, _n, c) => {
          const dry = smooth(0.55, 0.8, fbm3(p.x * 0.23, 0, p.z * 0.23, 3, 83));
          c.lerp(tmp.setHex(0x7d8044), dry * 0.6);
          // 根元は暗く、先は明るい
          c.multiplyScalar(0.55 + 0.6 * clamp01((p.y - forestHeight(p.x, p.z)) / GRASS.height));
        },
      },
    ]),
  ));
  mesh.name = 'Grass';
  return mesh;
}

/** 森の小川の水面。北を東西に流れ、長さ120m。音源（#11）はこの線に沿って置く */
export function createForestStream(): Mesh {
  const segments = 160;
  const geometry = new BufferGeometry();
  const positions: number[] = [];
  const half = STREAM.width / 2 + 0.3;
  for (let i = 0; i < segments; i += 1) {
    const xa = -60 + (120 * i) / segments;
    const xb = -60 + (120 * (i + 1)) / segments;
    const a0 = [xa, STREAM.waterY, streamZ(xa) - half];
    const a1 = [xa, STREAM.waterY, streamZ(xa) + half];
    const b0 = [xb, STREAM.waterY, streamZ(xb) - half];
    const b1 = [xb, STREAM.waterY, streamZ(xb) + half];
    positions.push(...a0, ...a1, ...b0, ...b0, ...a1, ...b1);
  }
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.computeVertexNormals();
  const mesh = new Mesh(
    geometry,
    createWaterMaterial({ color: 0x2b4a44, amplitude: 0.02, wavelength: 1.1, speed: 0.7, opacity: 0.9, ripple: 0.9, roughness: 0.22, reflection: 0.55 }),
  );
  mesh.name = 'ForestStream';
  return mesh;
}

/** 海辺の砂浜。西（-X）の海に向かって下り、東は草の生えた砂丘になる。波打ち際は濡れて暗い */
export function createBeach(): Mesh {
  const beach = terrain(
    'Beach',
    { x0: SHORE_X - 6, x1: 80, z0: -90, z1: 90 },
    [90, 160],
    beachHeight,
    (x, z, y, _slope, out) => {
      const patch = fbm3(x * 0.1, 0, z * 0.1, 4, 89);
      out.color.setHex(0xd9c8a2);
      out.color.lerp(tmp.setHex(0xc9b48a), smooth(0.4, 0.7, patch) * 0.8);
      // 打ち上げられた海藻や貝の、少し暗い帯
      const wrack = smooth(0.35, 0, Math.abs(x - (SHORE_X + 2.4 + (patch - 0.5) * 2)));
      out.color.lerp(tmp.setHex(0x8f7d5d), wrack * 0.5);
      // 濡れた砂。海面に近いほど暗く、少し青みに寄る
      const wet = smooth(SEA_LEVEL + 0.25, SEA_LEVEL - 0.05, y);
      out.color.lerp(tmp.setHex(0x8a7656), wet);
      out.color.lerp(tmp.setHex(0x5e5444), smooth(SEA_LEVEL, SEA_LEVEL - 0.3, y));
      // 砂丘の草。高い所ほど多く、まだらに生える
      const grass = smooth(0.6, 1.3, y + (patch - 0.5) * 0.8);
      out.color.lerp(tmp.setHex(patch > 0.55 ? 0x7c8a4e : 0x6a7a42), grass);
      out.mask[0] = 0;
      out.mask[1] = 1 - grass;
      out.mask[2] = 0;
      out.mask[3] = grass;
    },
    { micro: 0.04, uvScale: 0.9, seed: 83 },
  );
  beach.add(createDuneGrass());
  return beach;
}

/**
 * 砂丘に生える浜の草。地面の色で草の色を付けた所（高い砂丘）にだけ、細く長い房をまばらに生やす。
 * 森の草と同じ作りで、風で揺れ、雨で濡れる
 */
function createDuneGrass(): Mesh {
  const rand = makeRandom(191);
  const bases: Vector3[] = [];
  for (let tries = 0; tries < 30000 && bases.length < 2600; tries += 1) {
    const x = 2 + rand() * 26;
    const z = -26 + rand() * 52;
    const y = beachHeight(x, z);
    const patch = fbm3(x * 0.1, 0, z * 0.1, 4, 89);
    const grass = smooth(0.6, 1.3, y + (patch - 0.5) * 0.8);
    if (rand() > grass * 0.9) continue;
    bases.push(new Vector3(x, y - 0.03, z));
  }
  return onGround(namedMesh(
    'DuneGrass',
    mergeParts([
      {
        geometry: grassTufts(bases, 0.45, rand),
        color: 0x7c8a4e,
        detail: 'foliage',
        uv: 'xz',
        uvScale: 0.3,
        shade: 0.3,
        tint: (p, _n, c) => {
          c.lerp(tmp.setHex(0xa59a62), smooth(0.4, 0.75, fbm3(p.x * 0.3, 0, p.z * 0.3, 3, 193)) * 0.6);
          c.multiplyScalar(0.6 + 0.55 * clamp01((p.y - beachHeight(p.x, p.z)) / 0.45));
        },
      },
    ]),
  ));
}

/** 海面。波打ち際から西へ約200m。波は東（岸）に向かって進む */
export function createSea(): Mesh {
  const width = 200;
  const plane = new PlaneGeometry(width, 260, 90, 70);
  plane.rotateX(-Math.PI / 2);
  plane.translate(SHORE_X + 4 - width / 2, SEA_LEVEL, 0);
  const mesh = new Mesh(
    plane,
    createWaterMaterial({ color: 0x1d4a5c, amplitude: 0.12, wavelength: 7, speed: 2.2, shore: { x: SHORE_X }, ripple: 0.5 }),
  );
  mesh.name = 'Sea';
  return mesh;
}

/**
 * 石が転がる地面の当たり判定の形。見た目の地面は細かすぎて物理には重いので、立つ位置の周り（一辺 28m）を
 * 粗い格子にした形を、地面と同じ高さの関数で作る。描かない（物理の形にだけ使う）
 */
export function createGroundCollider(place: 'forest' | 'coast'): Mesh {
  const size = 28;
  const g = new PlaneGeometry(size, size, 36, 36);
  g.rotateX(-Math.PI / 2);
  const pos = g.getAttribute('position');
  const height = place === 'coast' ? beachHeight : forestHeight;
  for (let i = 0; i < pos.count; i += 1) pos.setY(i, height(pos.getX(i), pos.getZ(i)));
  g.computeVertexNormals();
  const mesh = new Mesh(g, groundMaterial);
  mesh.name = `GroundCollider-${place}`;
  mesh.visible = false;
  return mesh;
}
