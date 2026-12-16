/**
 * 雨を手で受ける操作の計算。
 *
 * 雨粒は頭の周りの広い範囲に降らせているため、手のひらほどの面積に当たる粒は1秒に1粒もない。
 * そのままでは手に当たったと感じられないので、手に当たる粒は、雨の量に合わせた頻度で手の上に直接作る。
 * このディレクトリのファイルは @iwsdk/core に依存させない。Node だけで単体テストできるようにするため
 */

export const RAIN_CATCH = {
  /** 雨の量が 1 のときに、片手に当たる粒の数（1秒あたり） */
  maxHitsPerSecond: 16,
  /** 手がこの高さ（m）より下にあるときは当てない。地面に置いた手や、腰より下に下ろした手 */
  minHandHeight: 0.6,
  /** 手に当たる粒が、見え始めてから手に届くまでの高さ（m）と落ちる速さ（m/秒） */
  incoming: { height: 0.7, speed: 8.5 },
  /** 1粒がはじけて飛ぶしぶきの数の範囲 */
  dropletsPerHit: { min: 5, max: 9 },
  /** しぶきの半径（m）の範囲。小さい粒ほど速く遠くへ飛ぶ */
  dropletRadius: { min: 0.0007, max: 0.0022 },
  /** しぶきが見えている秒数の範囲 */
  dropletLifeSeconds: { min: 0.35, max: 0.7 },
  /** しぶきの飛ぶ速さ（m/秒）。横と上 */
  dropletSpeed: { side: { min: 0.35, max: 1.3 }, up: { min: 0.5, max: 1.5 } },
  /** 当たったところに広がる輪（王冠）の、最後の半径（m）と秒数 */
  crown: { radius: 0.022, seconds: 0.14 },
  /** 手の上に残る水滴。当たった粒がこの割合で残り、この秒数のあいだ手の上をゆっくり伝う */
  bead: { chance: 0.45, seconds: { min: 1.2, max: 3 }, radius: { min: 0.0015, max: 0.0035 }, spread: 0.035 },
  /** 1粒の音の大きさ（0〜1）の範囲。粒ごとにばらつかせる */
  hitLevel: { min: 0.12, max: 0.3 },
  /** コントローラーに伝える振動の強さ（0〜1）と長さ（ミリ秒） */
  haptic: { intensity: 0.12, ms: 6 },
} as const;

/**
 * このフレームに手に当たる粒の数を数える。
 * carry は前のフレームまでの端数で、[今回の粒の数, 次へ持ち越す端数] を返す。
 * jitter（0 以上 1 未満の乱数）で間隔をばらつかせ、等間隔の機械的な音にならないようにする
 */
export function hitsThisFrame(
  amount: number,
  handHeight: number,
  delta: number,
  carry: number,
  jitter: number,
): [hits: number, carry: number] {
  if (amount <= 0 || handHeight < RAIN_CATCH.minHandHeight) return [0, 0];
  const expected = RAIN_CATCH.maxHitsPerSecond * Math.min(1, amount) * delta * (0.5 + jitter);
  const total = carry + expected;
  const hits = Math.floor(total);
  return [hits, total - hits];
}
