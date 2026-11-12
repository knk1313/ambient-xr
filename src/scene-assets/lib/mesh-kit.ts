import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from '@iwsdk/core';

/** 同じシードなら同じ並びになる乱数（mulberry32）。0 以上 1 未満を返す */
export function makeRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface ColoredPart {
  geometry: BufferGeometry;
  color: number;
  matrix?: Matrix4;
  /** 頂点ごとの色のむら（0〜1）。面ごとに明るさを少し変え、単色ののっぺりを避ける */
  shade?: number;
}

/**
 * 色付きの部品を1つの形にまとめる。インデックスを外して面ごとの法線にし、ローポリの面が見えるようにする。
 * 1つのメッシュにすると、シーンでくり返し置いたときに InstancedMesh になり、描画呼び出しが減る
 */
export function mergeColored(parts: ColoredPart[], seed = 1): BufferGeometry {
  const rand = makeRandom(seed);
  const positions: number[] = [];
  const colors: number[] = [];
  const c = new Color();
  for (const part of parts) {
    const g = (part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone());
    if (part.matrix) g.applyMatrix4(part.matrix);
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i += 3) {
      c.setHex(part.color);
      const k = 1 + ((rand() - 0.5) * 2 * (part.shade ?? 0.08));
      for (let v = 0; v < 3; v += 1) {
        positions.push(pos.getX(i + v), pos.getY(i + v), pos.getZ(i + v));
        colors.push(c.r * k, c.g * k, c.b * k);
      }
    }
    g.dispose();
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  out.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

/**
 * 頂点を乱数でずらし、岩や葉のかたまりを自然な形にする。
 * 同じ位置にある頂点（面の角を共有する頂点）は同じだけずらし、面の間が割れないようにする
 */
export function jitter(geometry: BufferGeometry, rand: () => number, amount: number): BufferGeometry {
  const pos = geometry.getAttribute('position');
  const offsets = new Map<string, [number, number, number]>();
  for (let i = 0; i < pos.count; i += 1) {
    const key = `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
    let o = offsets.get(key);
    if (o == null) {
      o = [(rand() - 0.5) * 2 * amount, (rand() - 0.5) * 2 * amount, (rand() - 0.5) * 2 * amount];
      offsets.set(key, o);
    }
    pos.setXYZ(i, pos.getX(i) + o[0], pos.getY(i) + o[1], pos.getZ(i) + o[2]);
  }
  return geometry;
}

/** 頂点の色を使う、つやのない素材。部品ごとに作らず共有する */
export const vertexColorMaterial = new MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.92,
  metalness: 0,
  flatShading: true,
});

export function namedMesh(name: string, geometry: BufferGeometry): Mesh {
  const mesh = new Mesh(geometry, vertexColorMaterial);
  mesh.name = name;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/** 位置、大きさ、Y軸まわりの回転から変換の行列を作る */
export function at(x: number, y: number, z: number, sx = 1, sy = sx, sz = sx, ry = 0): Matrix4 {
  const m = new Matrix4().makeRotationY(ry);
  m.scale(new Vector3(sx, sy, sz));
  m.setPosition(x, y, z);
  return m;
}
