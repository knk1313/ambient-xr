/**
 * 水面の波紋と水しぶきを頼む受け口。手で水に触れる（HandTouchSystem）、石が水に落ちる（PebbleSystem）などが頼み、
 * 波紋は RippleSystem、しぶきは RainCatchSystem がまとめて描く。
 * 頼みは決まった数の入れ物に入れ、フレームごとにオブジェクトを作らない
 */

const MAX = 32;

/** 1つの頼み。x, y, z は位置（m）、size は波紋の大きさ（m）かしぶきの粒の数、power は強さ（0〜1） */
export interface EffectQueue {
  readonly data: Float32Array;
  count: number;
}

const queue = (): EffectQueue => ({ data: new Float32Array(MAX * 5), count: 0 });

export const rippleRequests = queue();
export const sprayRequests = queue();

function push(q: EffectQueue, x: number, y: number, z: number, size: number, power: number): void {
  if (q.count >= MAX) return;
  const o = q.count * 5;
  q.data[o] = x;
  q.data[o + 1] = y;
  q.data[o + 2] = z;
  q.data[o + 3] = size;
  q.data[o + 4] = power;
  q.count += 1;
}

/** 水面に波紋を広げる。size は最後の半径（m） */
export function requestRipple(x: number, y: number, z: number, size: number, power: number): void {
  push(rippleRequests, x, y, z, size, power);
}

/** 水しぶきを飛ばす。count は粒の数、power は飛ぶ速さの倍率 */
export function requestSpray(x: number, y: number, z: number, count: number, power: number): void {
  push(sprayRequests, x, y, z, count, power);
}
