/**
 * 投げた小石が水面に当たったときの計算（水切り）。
 *
 * 速く、浅い角度で水面に当たった石は跳ねる。跳ねるたびに遅くなり、遅いか角度が深いと沈む。
 * 沈んだ石は、しばらくしてから拾える場所に戻す。
 * このディレクトリのファイルは @iwsdk/core に依存させない。Node だけで単体テストできるようにするため
 */

export const PEBBLE_WATER = {
  /** 跳ねるのに要る、水平の速さ（m/秒） */
  minSpeed: 2.2,
  /** 跳ねるのに要る浅さ。落ちる速さが、水平の速さのこの割合より小さいこと */
  maxSlope: 0.7,
  /** 1回跳ねるたびに、水平の速さに掛ける値と、上へ返す速さ（落ちる速さに掛ける値と、足す値、m/秒） */
  keep: 0.82,
  bounce: { scale: 0.45, add: 0.9 },
  /** 跳ねる回数の上限 */
  maxSkips: 8,
  /** 沈んでから、拾える場所に戻すまでの秒数 */
  respawnSeconds: 3,
} as const;

/**
 * 水面に当たった石が跳ねるなら、跳ねた後の速さ [vx, vy, vz] を返す。沈むなら null。
 * skips は、それまでに跳ねた回数
 */
export function skipVelocity(vx: number, vy: number, vz: number, skips: number): [number, number, number] | null {
  const horizontal = Math.hypot(vx, vz);
  if (skips >= PEBBLE_WATER.maxSkips || horizontal < PEBBLE_WATER.minSpeed || vy >= 0) return null;
  if (-vy > horizontal * PEBBLE_WATER.maxSlope) return null;
  const { keep, bounce } = PEBBLE_WATER;
  return [vx * keep, -vy * bounce.scale + bounce.add, vz * keep];
}
