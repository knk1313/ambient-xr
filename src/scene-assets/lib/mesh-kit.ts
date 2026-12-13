import { BufferAttribute, BufferGeometry, Color, Matrix4, Mesh, Vector3 } from '@iwsdk/core';
import { DETAIL_CHANNEL, type DetailKind, natureMaterial } from './nature-material.js';
import { fbm3 } from './noise.js';

/** 1つの形にまとめる部品 */
export interface Part {
  geometry: BufferGeometry;
  /** 基本の色 */
  color: number;
  matrix?: Matrix4;
  /** 重ねる模様の種類（nature-material.ts） */
  detail: DetailKind;
  /**
   * 模様の貼り方。own は形が持つ uv を使う（幹や枝のように、自分で巻き付け方を決めた形）。
   * box は面の向きに近い軸で投影し、xz は上から投影する
   */
  uv: 'own' | 'box' | 'xz';
  /** 模様1枚の大きさ（m）。own のときは uv に掛ける倍率の逆数 */
  uvScale?: number;
  /** 法線を、この点から外へ向かう方向に寄せる割合（0〜1）。葉のかたまりを、ふんわりした塊に見せる */
  radial?: { center: Vector3; amount: number };
  /** 面ごとの法線にする（角の立った岩の欠けなど）。既定はなめらかな法線 */
  flat?: boolean;
  /** 位置のノイズで頂点の明るさを変える強さ（0〜1） */
  shade?: number;
  /** 頂点ごとに色を変える。p は変換後の位置、n は法線。c を書き換える */
  tint?: (p: Vector3, n: Vector3, c: Color) => void;
}

const keyOf = (x: number, y: number, z: number) => `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;

/**
 * 三角形の並び（インデックスなし）から、なめらかな法線を計算する。
 * 同じ位置の頂点は、まわりの面の法線（面積で重み付け）の平均にする
 */
function smoothNormals(pos: ArrayLike<number>, flat: boolean): Float32Array {
  const count = pos.length / 3;
  const normals = new Float32Array(pos.length);
  const sums = new Map<string, Vector3>();
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const face = new Vector3();
  const faces: Vector3[] = [];
  for (let i = 0; i < count; i += 3) {
    a.fromArray(pos, i * 3);
    b.fromArray(pos, i * 3 + 3);
    c.fromArray(pos, i * 3 + 6);
    face.subVectors(c, b).cross(a.clone().sub(b));
    faces.push(face.clone());
    if (flat) continue;
    for (let v = 0; v < 3; v += 1) {
      const k = keyOf(pos[(i + v) * 3], pos[(i + v) * 3 + 1], pos[(i + v) * 3 + 2]);
      const s = sums.get(k);
      if (s) s.add(face);
      else sums.set(k, face.clone());
    }
  }
  for (let i = 0; i < count; i += 1) {
    const n = flat
      ? faces[Math.floor(i / 3)].clone()
      : (sums.get(keyOf(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])) as Vector3).clone();
    n.normalize().toArray(normals, i * 3);
  }
  return normals;
}

/**
 * 部品を1つの形にまとめる。位置、法線、頂点の色、模様の uv と種類（detailMask）を持たせる。
 * 1つのメッシュにすると、シーンでくり返し置いたときに InstancedMesh になり、描画呼び出しが減る
 */
export function mergeParts(parts: Part[]): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const masks: number[] = [];
  const p = new Vector3();
  const n = new Vector3();
  const out = new Vector3();
  const c = new Color();
  for (const part of parts) {
    const g = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
    if (part.matrix) g.applyMatrix4(part.matrix);
    const pos = g.getAttribute('position').array;
    const own = g.getAttribute('uv');
    const partNormals = smoothNormals(pos, part.flat ?? false);
    const mask = [0, 0, 0, 0];
    mask[DETAIL_CHANNEL[part.detail]] = 1;
    const scale = part.uvScale ?? 1;
    const count = pos.length / 3;
    for (let i = 0; i < count; i += 1) {
      p.fromArray(pos, i * 3);
      n.fromArray(partNormals, i * 3);
      if (part.radial) {
        out.subVectors(p, part.radial.center).normalize();
        n.lerp(out, part.radial.amount).normalize();
      }
      c.setHex(part.color);
      if (part.tint) part.tint(p, n, c);
      const k = 1 + (fbm3(p.x * 1.7, p.y * 1.7, p.z * 1.7, 5, 3) - 0.5) * 2 * (part.shade ?? 0.15);
      positions.push(p.x, p.y, p.z);
      normals.push(n.x, n.y, n.z);
      colors.push(c.r * k, c.g * k, c.b * k);
      masks.push(...mask);
      if (part.uv === 'own' && own) uvs.push(own.getX(i) / scale, own.getY(i) / scale);
      else if (part.uv === 'xz') uvs.push(p.x / scale, p.z / scale);
      else {
        // 三角形ごとに、面の向きに最も近い軸で投影する（三角形の中で uv がずれないように）
        const f = partNormals.subarray(Math.floor(i / 3) * 9, Math.floor(i / 3) * 9 + 3);
        const ax = Math.abs(f[0]);
        const ay = Math.abs(f[1]);
        const az = Math.abs(f[2]);
        if (ay >= ax && ay >= az) uvs.push(p.x / scale, p.z / scale);
        else if (ax >= az) uvs.push(p.z / scale, p.y / scale);
        else uvs.push(p.x / scale, p.y / scale);
      }
    }
    g.dispose();
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  geometry.setAttribute('detailUv', new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setAttribute('detailMask', new BufferAttribute(new Float32Array(masks), 4));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * 頂点を乱数でずらし、岩や葉のかたまりを自然な形にする。
 * 同じ位置にある頂点（面の角を共有する頂点）は同じだけずらし、面の間が割れないようにする
 */
export function jitter(geometry: BufferGeometry, rand: () => number, amount: number): BufferGeometry {
  const pos = geometry.getAttribute('position');
  const offsets = new Map<string, [number, number, number]>();
  for (let i = 0; i < pos.count; i += 1) {
    const key = keyOf(pos.getX(i), pos.getY(i), pos.getZ(i));
    let o = offsets.get(key);
    if (o == null) {
      o = [(rand() - 0.5) * 2 * amount, (rand() - 0.5) * 2 * amount, (rand() - 0.5) * 2 * amount];
      offsets.set(key, o);
    }
    pos.setXYZ(i, pos.getX(i) + o[0], pos.getY(i) + o[1], pos.getZ(i) + o[2]);
  }
  return geometry;
}

/**
 * 頂点を、中心から外へ向かう方向に、位置のノイズの分だけ押し出す。
 * 岩の凹凸や、葉のかたまりのでこぼこした輪郭を作る。同じ位置の頂点は同じだけ動くので、面は割れない
 */
export function displace(geometry: BufferGeometry, amount: number, frequency: number, seed: number): BufferGeometry {
  const pos = geometry.getAttribute('position');
  const v = new Vector3();
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i);
    const len = v.length();
    if (len < 1e-6) continue;
    const d = (fbm3(v.x * frequency, v.y * frequency, v.z * frequency, 4, seed) - 0.5) * 2 * amount;
    v.multiplyScalar((len + d) / len);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  return geometry;
}

export function namedMesh(name: string, geometry: BufferGeometry): Mesh {
  const mesh = new Mesh(geometry, natureMaterial);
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
