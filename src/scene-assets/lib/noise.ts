/**
 * 形と模様を作るためのノイズ。どれも同じ入力なら同じ値を返し、DOM や時計に依存しない。
 * アセットの定義はアプリとエディターで2回評価されるため、乱数の状態を持たない作りにする
 */

import { randomAt } from '../../lib/random.js';

const fade = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const wrap = (i: number, p: number) => ((i % p) + p) % p;

/** 格子点の乱数（0〜1）。x と y を1つの番号にまとめて引く */
function lattice2(ix: number, iy: number, seed: number): number {
  return randomAt(seed, Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663));
}

function lattice3(ix: number, iy: number, iz: number, seed: number): number {
  return randomAt(seed, Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ Math.imul(iz, 83492791));
}

/**
 * 周期のある2次元のバリューノイズ（0〜1）。u, v は 0〜1 で1周し、px, py はその間の格子の数。
 * テクスチャの端どうしがつながり、くり返し貼っても継ぎ目が出ない
 */
export function tileNoise(u: number, v: number, px: number, py: number, seed: number): number {
  const x = u * px;
  const y = v * py;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = fade(x - ix);
  const fy = fade(y - iy);
  const x0 = wrap(ix, px);
  const x1 = wrap(ix + 1, px);
  const y0 = wrap(iy, py);
  const y1 = wrap(iy + 1, py);
  return lerp(
    lerp(lattice2(x0, y0, seed), lattice2(x1, y0, seed), fx),
    lerp(lattice2(x0, y1, seed), lattice2(x1, y1, seed), fx),
    fy,
  );
}

/** 周期のある fbm（0〜1）。オクターブごとに格子を2倍に細かくし、重みを半分にする */
export function tileFbm(u: number, v: number, px: number, py: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves; o += 1) {
    sum += amp * tileNoise(u, v, px << o, py << o, seed + o * 131);
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

/**
 * 周期のあるセルノイズ。最も近い点までの距離（セルの大きさで割った値）と、そのセルの乱数を返す。
 * 葉の粒や小石のような、まとまった斑点を作る
 */
export function tileCells(u: number, v: number, period: number, seed: number): { dist: number; id: number } {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let best = 9;
  let id = 0;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const cx = wrap(ix + dx, period);
      const cy = wrap(iy + dy, period);
      const px = ix + dx + lattice2(cx, cy, seed);
      const py = iy + dy + lattice2(cx, cy, seed + 7);
      const d = Math.hypot(px - x, py - y);
      if (d < best) {
        best = d;
        id = lattice2(cx, cy, seed + 13);
      }
    }
  }
  return { dist: best, id };
}

/** 3次元のバリューノイズ（0〜1）。岩の凹凸や地面の細かな起伏に使う */
export function noise3(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = fade(x - ix);
  const fy = fade(y - iy);
  const fz = fade(z - iz);
  const c = (dx: number, dy: number, dz: number) => lattice3(ix + dx, iy + dy, iz + dz, seed);
  return lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), fx), lerp(c(0, 1, 0), c(1, 1, 0), fx), fy),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), fx), lerp(c(0, 1, 1), c(1, 1, 1), fx), fy),
    fz,
  );
}

/** 3次元の fbm（0〜1） */
export function fbm3(x: number, y: number, z: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o += 1) {
    sum += amp * noise3(x * freq, y * freq, z * freq, seed + o * 131);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}
