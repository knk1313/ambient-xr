/**
 * 同じシードなら同じ並びになる乱数（mulberry32）。部品の形、木の配置、雨の強さのゆらぎで使う。
 * どこからも依存しない。scripts/ から Node で直接読み込めるようにするため
 */

/** 0 以上 1 未満の乱数を順に返す関数を作る */
export function makeRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    return scramble(state);
  };
}

/** シードと番号の組から、0 以上 1 未満の乱数を1つ決める。状態を持たずに引ける */
export function randomAt(seed: number, index: number): number {
  return scramble(((seed ^ Math.imul(index, 0x9e3779b1)) + 0x6d2b79f5) >>> 0);
}

function scramble(value: number): number {
  let t = value;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
