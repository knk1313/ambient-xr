/**
 * 森と海辺の地形の配置。部品の形と、#11 で音源を置く位置の両方がここを使う。
 * 座標は、利用者が立つ位置を原点とし、北を -Z、東を +X とする（太陽の方位と同じ）
 */

/** 森の小川の中心線の z（m）。利用者の北、約7m 先を東西に流れる */
export function streamZ(x: number): number {
  return -7 + 1.5 * Math.sin(x * 0.12);
}

/** 小川の幅（m）と、水面の高さ（m） */
export const STREAM = { width: 2.2, waterY: -0.22, bankWidth: 1.6, depth: 0.45 } as const;

/** 森の地面の高さ（m）。ゆるい起伏があり、利用者の足元は平らで、小川の部分がくぼむ */
export function forestHeight(x: number, z: number): number {
  const undulation = Math.sin(x * 0.21) * Math.cos(z * 0.17) * 0.25 + Math.sin((x + z) * 0.07) * 0.35;
  const flatten = Math.min(1, Math.hypot(x, z) / 4);
  const fromStream = Math.abs(z - streamZ(x));
  const half = STREAM.width / 2;
  let channel = 0;
  if (fromStream < half) channel = STREAM.depth;
  else if (fromStream < half + STREAM.bankWidth) {
    channel = STREAM.depth * (1 - (fromStream - half) / STREAM.bankWidth);
  }
  return undulation * flatten - channel;
}

/** 海辺の水面の高さ（m）。海は西（-X）にある */
export const SEA_LEVEL = -0.35;

/** 海辺の砂浜の高さ（m）。西に向かって海へ下り、東は砂丘になる */
export function beachHeight(x: number, z: number): number {
  if (x < 0) return x * 0.045;
  const dune = Math.max(0, x - 8);
  return Math.min(2.2, dune * 0.12) + Math.sin(z * 0.15 + x * 0.1) * Math.min(0.4, dune * 0.05);
}

/** 波打ち際の x（m）。砂浜の高さが海面と同じになる位置 */
export const SHORE_X = SEA_LEVEL / 0.045;

/**
 * (x, z) の水面の高さ（m）。森の小川か、海辺の海の上でなければ null。
 * 手を水に入れる操作、石が水に落ちたときの判定、雨の輪が使う
 */
export function waterSurface(place: 'forest' | 'coast', x: number, z: number): number | null {
  if (place === 'coast') return x < SHORE_X ? SEA_LEVEL : null;
  return Math.abs(z - streamZ(x)) < STREAM.width / 2 - 0.1 ? STREAM.waterY : null;
}
