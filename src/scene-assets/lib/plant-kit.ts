/**
 * 木と茂みの形を作る道具。幹や枝の管、針葉樹の枝の段、葉のかたまりを作る。
 * どの形も、三角形の向きを外側にそろえて返す（素材は表の面だけを描くため）
 */

import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from '@iwsdk/core';
import { displace, jitter } from './mesh-kit.js';

const e1 = new Vector3();
const e2 = new Vector3();
const nrm = new Vector3();
const cen = new Vector3();

/** 三角形を足す。法線が hint（外側の向き）と反対なら、頂点の順を入れ替える */
function pushTri(
  out: number[],
  uvOut: number[] | null,
  a: Vector3,
  b: Vector3,
  c: Vector3,
  hint: (centroid: Vector3) => Vector3,
  uvs?: [number, number][],
): void {
  e1.subVectors(b, a);
  e2.subVectors(c, a);
  nrm.crossVectors(e1, e2);
  cen.copy(a).add(b).add(c).multiplyScalar(1 / 3);
  const flip = nrm.dot(hint(cen)) < 0;
  const order = flip ? [a, c, b] : [a, b, c];
  const uvOrder = uvs && (flip ? [uvs[0], uvs[2], uvs[1]] : uvs);
  for (const v of order) out.push(v.x, v.y, v.z);
  if (uvOut && uvOrder) for (const t of uvOrder) uvOut.push(t[0], t[1]);
}

function toGeometry(positions: number[], uvs: number[] | null): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  if (uvs) g.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  return g;
}

/**
 * 中心線に沿って太さの変わる管を作る（幹、枝、根）。端は閉じない。
 * uv は、u が周り（0〜uRepeat）、v が中心線に沿った長さ（m）。uRepeat を整数にすると模様の継ぎ目が出ない
 */
export function tube(path: Vector3[], radii: number[], sides: number, uRepeat = 2): BufferGeometry {
  const rings: Vector3[][] = [];
  const lengths: number[] = [];
  let normal = new Vector3(1, 0, 0);
  let length = 0;
  for (let i = 0; i < path.length; i += 1) {
    const prev = path[Math.max(0, i - 1)];
    const next = path[Math.min(path.length - 1, i + 1)];
    const t = new Vector3().subVectors(next, prev).normalize();
    // 前の輪の向きを引き継ぎ、管がねじれないようにする
    normal = normal.clone().sub(t.clone().multiplyScalar(normal.dot(t)));
    if (normal.lengthSq() < 1e-6) normal = new Vector3(0, 0, 1).cross(t);
    normal.normalize();
    const binormal = new Vector3().crossVectors(t, normal);
    if (i > 0) length += path[i].distanceTo(path[i - 1]);
    lengths.push(length);
    const ring: Vector3[] = [];
    for (let k = 0; k <= sides; k += 1) {
      const a = (k / sides) * Math.PI * 2;
      ring.push(
        path[i]
          .clone()
          .addScaledVector(normal, Math.cos(a) * radii[i])
          .addScaledVector(binormal, Math.sin(a) * radii[i]),
      );
    }
    rings.push(ring);
  }
  const positions: number[] = [];
  const uvs: number[] = [];
  for (let i = 0; i < rings.length - 1; i += 1) {
    const axis = path[i].clone().add(path[i + 1]).multiplyScalar(0.5);
    const hint = (c: Vector3) => c.clone().sub(axis);
    for (let k = 0; k < sides; k += 1) {
      const u0 = (k / sides) * uRepeat;
      const u1 = ((k + 1) / sides) * uRepeat;
      const a = rings[i][k];
      const b = rings[i][k + 1];
      const c = rings[i + 1][k];
      const d = rings[i + 1][k + 1];
      pushTri(positions, uvs, a, b, c, hint, [[u0, lengths[i]], [u1, lengths[i]], [u0, lengths[i + 1]]]);
      pushTri(positions, uvs, b, d, c, hint, [[u1, lengths[i]], [u1, lengths[i + 1]], [u0, lengths[i + 1]]]);
    }
  }
  return toGeometry(positions, uvs);
}

/** 2点の間を、途中で少し曲がる中心線にする。sag は真ん中で下へ垂れる量（m） */
export function bentPath(from: Vector3, to: Vector3, steps: number, sag: number, rand: () => number, wobble = 0): Vector3[] {
  const out: Vector3[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const p = from.clone().lerp(to, t);
    p.y -= Math.sin(t * Math.PI) * sag;
    if (i > 0 && i < steps) {
      p.x += (rand() - 0.5) * wobble;
      p.z += (rand() - 0.5) * wobble;
    }
    out.push(p);
  }
  return out;
}

/**
 * 針葉樹の枝の1段。幹から外へ垂れ下がる、ぎざぎざの縁を持つ傘の形で、下側も閉じる。
 * top は幹に付く高さ、radius は枝の先までの半径、points は縁の枝先の数
 */
export function coniferTier(opts: {
  top: number;
  height: number;
  radius: number;
  points: number;
  rotation: number;
  rand: () => number;
}): BufferGeometry {
  const { top, height, radius, points, rotation, rand } = opts;
  const n = points * 2;
  const rim = top - height;
  // 断面（半径の割合、高さ）。上の面は外ほど垂れ、下の面は幹の近くで少し持ち上がる
  const profile: [number, number][] = [
    [0.06, top],
    [0.35, top - height * 0.22],
    [0.7, top - height * 0.6],
    [1, rim],
    [0.6, rim + height * 0.22],
    [0.08, rim + height * 0.42],
  ];
  const tipR = Array.from({ length: n }, (_, k) => (k % 2 === 0 ? 1 + (rand() - 0.5) * 0.25 : 0.62 + rand() * 0.12));
  const tipDrop = Array.from({ length: n }, (_, k) => (k % 2 === 0 ? height * (0.15 + rand() * 0.2) : 0));
  const rings = profile.map(([r, y], j) =>
    Array.from({ length: n + 1 }, (_, k) => {
      const kk = k % n;
      const a = rotation + (kk / n) * Math.PI * 2;
      // 枝先のぎざぎざは、縁に近い輪ほど強くする
      const reach = r < 0.5 ? 1 : 1 + (tipR[kk] - 1) * ((r - 0.5) / 0.5);
      const rr = radius * r * reach;
      const drop = j === 3 ? tipDrop[kk] : j === 2 || j === 4 ? tipDrop[kk] * 0.5 : 0;
      return new Vector3(Math.cos(a) * rr, y - drop, Math.sin(a) * rr);
    }),
  );
  const positions: number[] = [];
  for (let j = 0; j < rings.length - 1; j += 1) {
    // 上の面（j < 3）は上と外へ、下の面は下へ向ける
    const hint = j < 3 ? (c: Vector3) => new Vector3(c.x * 0.3, 1, c.z * 0.3) : () => new Vector3(0, -1, 0);
    for (let k = 0; k < n; k += 1) {
      pushTri(positions, null, rings[j][k], rings[j][k + 1], rings[j + 1][k], hint);
      pushTri(positions, null, rings[j][k + 1], rings[j + 1][k + 1], rings[j + 1][k], hint);
    }
  }
  return toGeometry(positions, null);
}

/** 葉のかたまり。球をノイズででこぼこにし、輪郭を葉の茂りらしくする */
export function leafClump(radius: number, detail: number, rand: () => number, seed: number): BufferGeometry {
  const g = new IcosahedronGeometry(radius, detail);
  // 大きなうねりで房に分け、細かなうねりで葉の重なりの凹凸を付ける
  displace(g, radius * 0.34, 2.2 / radius, seed);
  displace(g, radius * 0.1, 7 / radius, seed + 7);
  return jitter(g, rand, radius * 0.04);
}

/**
 * 葉のかたまりの表面に生やす、小さな葉の板。かたまりの輪郭を細かく割り、葉が重なって茂るように見せる。
 * 1枚は、葉の付け根から先へ少し反った2つの三角形（ひし形）で、外側を向ける。
 * 中心は原点で、radius はかたまりの半径（m）、count は枚数、size は葉の長さ（m）
 */
export function leafCards(radius: number, count: number, size: number, rand: () => number): BufferGeometry {
  const positions: number[] = [];
  const out = (c: Vector3) => c.clone();
  const n = new Vector3();
  const t = new Vector3();
  const b = new Vector3();
  for (let i = 0; i < count; i += 1) {
    // 球の上に均等に散らし、下向きの面は少なめにする（下は影になって見えにくい）
    const y = 1 - 2 * rand() * (0.55 + 0.45 * rand());
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = rand() * Math.PI * 2;
    n.set(Math.cos(a) * r, y, Math.sin(a) * r).normalize();
    const base = n.clone().multiplyScalar(radius * (0.8 + rand() * 0.3));
    // 葉の向き：外へ傾けながら、表面に沿って伸ばす
    t.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(n).normalize();
    b.crossVectors(n, t).normalize();
    const len = size * (0.7 + rand() * 0.6);
    const wid = len * (0.38 + rand() * 0.18);
    const tip = base.clone().addScaledVector(t, len).addScaledVector(n, len * (0.45 + rand() * 0.5));
    const mid = base.clone().addScaledVector(t, len * 0.5).addScaledVector(n, len * 0.12);
    const left = mid.clone().addScaledVector(b, wid * 0.5);
    const right = mid.clone().addScaledVector(b, -wid * 0.5);
    pushTri(positions, null, base, left, right, out);
    pushTri(positions, null, left, tip, right, out);
  }
  return toGeometry(positions, null);
}

/**
 * 針葉樹の段の縁に付ける、枝先の房。段の縁から外へ、少し垂れ下がるように細い葉の板を出し、
 * 段の輪郭をなめらかなスカートではなく、針葉の枝先らしいぎざぎざにする。
 * rimY は段の縁の高さ（m）、radius は段の半径（m）、count は房の数、length は房の長さ（m）
 */
export function needleFringe(rimY: number, radius: number, count: number, length: number, rand: () => number): BufferGeometry {
  const positions: number[] = [];
  const axisHint = (c: Vector3) => new Vector3(c.x, 0, c.z);
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2 + rand() * 0.5;
    const out = new Vector3(Math.cos(a), 0, Math.sin(a));
    const side = new Vector3(-out.z, 0, out.x);
    const r = radius * (0.72 + rand() * 0.25);
    const len = length * (0.7 + rand() * 0.6);
    const wid = len * (0.22 + rand() * 0.12);
    const base = out.clone().multiplyScalar(r).setY(rimY + 0.04 + rand() * 0.08);
    const tip = base.clone().addScaledVector(out, len).setY(base.y - len * (0.35 + rand() * 0.35));
    const mid = base.clone().lerp(tip, 0.45);
    pushTri(positions, null, base, mid.clone().addScaledVector(side, wid * 0.5), mid.clone().addScaledVector(side, -wid * 0.5), axisHint);
    pushTri(positions, null, mid.clone().addScaledVector(side, wid * 0.5), tip, mid.clone().addScaledVector(side, -wid * 0.5), axisHint);
  }
  return toGeometry(positions, null);
}

/**
 * 草の房。1つの房は、根元から外へ少し傾いた細い葉（三角形）を3枚、120度ずつ回して並べる。
 * どこから見ても2枚ほどが表を向くので、片面だけを描く素材でも房に見える。
 * bases は房の根元の位置（m）、height は葉の長さの目安（m）
 */
export function grassTufts(bases: Vector3[], height: number, rand: () => number): BufferGeometry {
  const positions: number[] = [];
  for (const base of bases) {
    const turn = rand() * Math.PI * 2;
    const hint = (c: Vector3) => new Vector3(c.x - base.x, 0.15, c.z - base.z);
    for (let k = 0; k < 3; k += 1) {
      const a = turn + (k * Math.PI * 2) / 3 + (rand() - 0.5) * 0.6;
      const out = new Vector3(Math.cos(a), 0, Math.sin(a));
      const side = new Vector3(-out.z, 0, out.x);
      const h = height * (0.55 + rand() * 0.9);
      const w = 0.016 + rand() * 0.016;
      const lean = h * (0.15 + rand() * 0.45);
      const root = base.clone().addScaledVector(out, 0.01);
      const tip = base.clone().addScaledVector(out, lean).setY(base.y + h);
      pushTri(positions, null, root.clone().addScaledVector(side, w), tip, root.clone().addScaledVector(side, -w), hint);
    }
  }
  return toGeometry(positions, null);
}
