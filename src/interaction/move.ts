/**
 * コントローラーのスティックで歩く操作の計算。
 *
 * スティックを前に倒すと、頭の向いている方向へ進み、横に倒すと、向きを変えずに横へ動く（回転はしない）。
 * 向きを変えるときは、体や頭を回す。高さは地面に合わせ、場所の外や海の中へは出ないようにする。
 * このディレクトリのファイルは @iwsdk/core に依存させない。Node だけで単体テストできるようにするため
 */

import type { Place } from '../environment/state.js';
import { SHORE_X } from '../scene-assets/lib/layout.js';

export const MOVE = {
  /** スティックをいっぱいに倒したときの速さ（m/秒）。歩く速さより少し遅くし、酔いにくくする */
  speed: 1.4,
  /** スティックのこの倒し方より小さい入力は無視する（指を置いただけで動かないように） */
  deadZone: 0.15,
  /** 原点からこの距離（m）より遠くへは行かない。地形と木は、この外は粗く作ってある */
  maxRadius: 30,
  /** 海辺で、波打ち際からこの距離（m）より海側へは行かない */
  seaMargin: 1,
} as const;

/** スティックの倒し方を、デッドゾーンを除いて 0〜1 に伸ばす。大きさが 1 を超えないようにする */
export function stickInput(x: number, y: number): [number, number] {
  const len = Math.hypot(x, y);
  if (len <= MOVE.deadZone) return [0, 0];
  const scaled = Math.min(1, (len - MOVE.deadZone) / (1 - MOVE.deadZone));
  return [(x / len) * scaled, (y / len) * scaled];
}

/**
 * スティック（x：右が正、y：手前が正。WebXR の向き）と、頭の前の向き（水平の fx, fz）から、
 * このフレームに動く量（dx, dz）を返す
 */
export function moveStep(stickX: number, stickY: number, fx: number, fz: number, delta: number): [number, number] {
  const [sx, sy] = stickInput(stickX, stickY);
  if (sx === 0 && sy === 0) return [0, 0];
  const len = Math.hypot(fx, fz);
  if (len < 1e-6) return [0, 0];
  const ux = fx / len;
  const uz = fz / len;
  // 右の向きは、前の向きを上から見て時計回りに 90度回したもの
  const rx = -uz;
  const rz = ux;
  const forward = -sy;
  const step = MOVE.speed * delta;
  return [(ux * forward + rx * sx) * step, (uz * forward + rz * sx) * step];
}

/** 動いた先の位置を、歩ける範囲の中に収める */
export function clampToArea(place: Place, x: number, z: number): [number, number] {
  let cx = x;
  let cz = z;
  const r = Math.hypot(cx, cz);
  if (r > MOVE.maxRadius) {
    cx *= MOVE.maxRadius / r;
    cz *= MOVE.maxRadius / r;
  }
  if (place === 'coast') cx = Math.max(cx, SHORE_X - MOVE.seaMargin);
  return [cx, cz];
}
