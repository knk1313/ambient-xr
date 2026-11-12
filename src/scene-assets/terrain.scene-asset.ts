import { BufferAttribute, BufferGeometry, Color, Mesh, PlaneGeometry } from '@iwsdk/core';
import { beachHeight, forestHeight, SEA_LEVEL, SHORE_X, STREAM, streamZ } from './lib/layout.js';
import { makeRandom } from '../lib/random.js';
import { namedMesh } from './lib/mesh-kit.js';
import { createWaterMaterial } from './lib/water.js';

/**
 * 平らな格子を、高さの関数と色の関数で地形にする。面ごとに色を決め、ローポリの面が見えるようにする。
 * 原点が利用者の立つ位置で、xz の範囲は [x0, x1] × [z0, z1]
 */
function terrain(
  name: string,
  range: { x0: number; x1: number; z0: number; z1: number },
  segments: [number, number],
  height: (x: number, z: number) => number,
  color: (x: number, z: number, y: number, rand: () => number) => number,
  seed: number,
): Mesh {
  const w = range.x1 - range.x0;
  const d = range.z1 - range.z0;
  const plane = new PlaneGeometry(w, d, segments[0], segments[1]);
  plane.rotateX(-Math.PI / 2);
  plane.translate(range.x0 + w / 2, 0, range.z0 + d / 2);
  const g = plane.toNonIndexed();
  plane.dispose();
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i += 1) {
    pos.setY(i, height(pos.getX(i), pos.getZ(i)));
  }
  const rand = makeRandom(seed);
  const colors = new Float32Array(pos.count * 3);
  const c = new Color();
  for (let i = 0; i < pos.count; i += 3) {
    const x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    c.setHex(color(x, z, y, rand));
    for (let v = 0; v < 3; v += 1) c.toArray(colors, (i + v) * 3);
  }
  g.setAttribute('color', new BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return namedMesh(name, g);
}

/** 森の地面。ゆるい起伏があり、北の小川の部分がくぼむ。半径約90m */
export function createForestFloor(): Mesh {
  return terrain(
    'ForestFloor',
    { x0: -90, x1: 90, z0: -90, z1: 90 },
    [120, 120],
    forestHeight,
    (x, z, _y, rand) => {
      if (Math.abs(z - streamZ(x)) < STREAM.width / 2 + STREAM.bankWidth) return rand() < 0.5 ? 0x56523f : 0x4f4b3b;
      const r = rand();
      return r < 0.6 ? 0x3e5a32 : r < 0.92 ? 0x43603a : 0x4c5a36;
    },
    71,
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
    createWaterMaterial({ color: 0x3b6f7a, amplitude: 0.025, wavelength: 1.1, speed: 0.7, opacity: 0.85 }),
  );
  mesh.name = 'ForestStream';
  return mesh;
}

/** 海辺の砂浜。西（-X）の海に向かって下り、東は草の生えた砂丘になる */
export function createBeach(): Mesh {
  return terrain(
    'Beach',
    { x0: SHORE_X - 6, x1: 80, z0: -90, z1: 90 },
    [60, 72],
    beachHeight,
    (x, _z, y, rand) => {
      if (y < SEA_LEVEL + 0.15) return rand() < 0.5 ? 0xa8956f : 0x9e8b66; // 濡れた砂
      if (y > 1.0) return rand() < 0.6 ? 0x7d8a52 : 0x6f7c48; // 砂丘の草
      const r = rand();
      return r < 0.6 ? 0xd8c7a0 : r < 0.9 ? 0xcfbd95 : 0xe0d1ad;
    },
    83,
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
    createWaterMaterial({ color: 0x2c5f78, amplitude: 0.12, wavelength: 7, speed: 2.2 }),
  );
  mesh.name = 'Sea';
  return mesh;
}
