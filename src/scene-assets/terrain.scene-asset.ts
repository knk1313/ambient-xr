import { BufferAttribute, BufferGeometry, Color, Mesh, PlaneGeometry } from '@iwsdk/core';
import { fbm3 } from './lib/noise.js';
import { beachHeight, forestHeight, SEA_LEVEL, SHORE_X, STREAM, streamZ } from './lib/layout.js';
import { namedMesh } from './lib/mesh-kit.js';
import { createWaterMaterial } from './lib/water.js';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const tmp = new Color();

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
  return namedMesh(name, g);
}

/** 森の地面。ゆるい起伏があり、北の小川の部分がくぼむ。半径約90m。苔、落ち葉、岸の泥をまだらに混ぜる */
export function createForestFloor(): Mesh {
  return terrain(
    'ForestFloor',
    { x0: -90, x1: 90, z0: -90, z1: 90 },
    [160, 160],
    forestHeight,
    (x, z, y, slope, out) => {
      const patch = fbm3(x * 0.08, 0, z * 0.08, 4, 73);
      const fine = fbm3(x * 0.5, 0, z * 0.5, 3, 79);
      out.color.setHex(0x3d5a2c);
      // 落ち葉の溜まった茶色い所と、湿って暗い苔の所
      out.color.lerp(tmp.setHex(0x5e4b31), smooth(0.56, 0.72, patch) * 0.6);
      out.color.lerp(tmp.setHex(0x2b4022), smooth(0.45, 0.25, patch) * 0.7);
      out.color.lerp(tmp.setHex(0x55703a), smooth(0.45, 0.75, fine) * 0.5);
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
  return terrain(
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
