/**
 * 呼吸に合わせる操作の計算。両手をゆっくり持ち上げる（息を吸う）と風と波が強まり、下ろす（吐く）と静まる。
 *
 * 手の高さは、頭からの高さで測り、歩いたり屈んだりしても変わらないようにする。ゆっくり上げた分だけ強さ（gust、0〜1）を
 * 足し、下ろした分だけ引く。普段の手の高さと比べないので、手を水に入れた後などでも、手を戻しただけで強まることはない。
 * 速い動き（物をつかむ、投げる）は呼吸とみなさない。動かさなければ、強さは時間とともに静まる。
 * このディレクトリのファイルは @iwsdk/core に依存させない。Node だけで単体テストできるようにするため
 */

export const BREATH = {
  /** この高さ（m）だけゆっくり上げると、強さが 0 から 1 になる */
  fullRaise: 0.3,
  /** 手の上下の速さがこれ（m/秒）より速いときは、呼吸とみなさない */
  maxSpeed: 0.7,
  /** 手を止めているとき、強さが静まる時定数（秒）。ひと呼吸（数秒）は保つ */
  leak: 8,
  /** 手が見えなくなったときに静まる時定数（秒） */
  lost: 1,
  /** 見せる強さが、求めた強さに近づく時定数（秒） */
  smoothing: 0.4,
} as const;

export interface BreathState {
  /** 手の上げ下げを足し合わせた強さ（0〜1） */
  raw: number;
  /** 見せる強さ（0〜1） */
  gust: number;
}

/**
 * このフレームの強さを求め、状態を進める。present は両手が出ているか。
 * speed は、両手の平均の高さの変わる速さ（m/秒、上が正）
 */
export function breathStep(state: BreathState, present: boolean, speed: number, delta: number): number {
  if (present) {
    if (Math.abs(speed) <= BREATH.maxSpeed) {
      state.raw = Math.min(1, Math.max(0, state.raw + (speed * delta) / BREATH.fullRaise));
    }
    state.raw *= Math.exp(-delta / BREATH.leak);
  } else {
    state.raw *= Math.exp(-delta / BREATH.lost);
  }
  state.gust += (state.raw - state.gust) * (1 - Math.exp(-delta / BREATH.smoothing));
  return state.gust;
}
