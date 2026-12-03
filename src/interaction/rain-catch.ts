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
  /** 1粒がはじけて飛ぶしぶきの数 */
  dropletsPerHit: 5,
  /** しぶきが見えている秒数 */
  dropletLifeSeconds: 0.35,
  /** しぶきの飛ぶ速さ（m/秒）。横と上 */
  dropletSpeed: { side: { min: 0.3, max: 0.9 }, up: { min: 0.5, max: 1.2 } },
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
