/**
 * 空をつかんで時刻を回す操作の計算。
 *
 * レイ（コントローラーや手の指す向き）を空に向けて押したまま横に動かすと、空を回すように時刻が進む。
 * 太陽は東（+X）から南を通って西へ動くので、西へ（方位が増える向きへ）動かすと時刻が進み、東へ動かすと戻る。
 * このディレクトリのファイルは @iwsdk/core に依存させない。Node だけで単体テストできるようにするため
 */

import { wrapHour } from '../environment/state.js';

export const SKY_DRAG = {
  /** レイがこの高度（度）より上を指しているときだけ、空をつかめる。下を指すときは、今までどおりパネルを開く */
  minElevationDeg: 20,
  /** レイを方位で 1度動かしたときに進む時間（時）。東から西まで 180度動かすと 12時間（昼から夜）になる */
  hoursPerDegree: 12 / 180,
  /** 手の小さなぶれで時刻が揺れないよう、1フレームの動きがこの角度（度）より小さいときは無視する */
  deadZoneDeg: 0.05,
} as const;

const DEG = 180 / Math.PI;

/** 向き（x, y, z）の方位（度）。北（-Z）を 0度、東（+X）を 90度とする時計回りで、0 以上 360 未満を返す */
export function azimuthDeg(x: number, z: number): number {
  return ((Math.atan2(x, -z) * DEG) % 360 + 360) % 360;
}

/** 向き（x, y, z）の高度（度）。水平が 0度、真上が 90度 */
export function elevationDeg(x: number, y: number, z: number): number {
  return Math.atan2(y, Math.hypot(x, z)) * DEG;
}

/** from から to への方位の差（度）。360度をまたいでも、近い向きの差を -180 より大きく 180 以下で返す */
export function azimuthDelta(from: number, to: number): number {
  const d = (((to - from) % 360) + 360) % 360;
  return d > 180 ? d - 360 : d;
}

/** 向きが空をつかめる高さか */
export function pointsAtSky(x: number, y: number, z: number): boolean {
  return elevationDeg(x, y, z) >= SKY_DRAG.minElevationDeg;
}

/** レイの方位の変化（度）から、進める時間（時）を求める。ぶれより小さい動きは 0 にする */
export function hoursForDrag(deltaDeg: number): number {
  if (Math.abs(deltaDeg) < SKY_DRAG.deadZoneDeg) return 0;
  return deltaDeg * SKY_DRAG.hoursPerDegree;
}

/** 時刻が from から to へ進む（戻る）間に、何回ちょうどの時（00分）をまたいだか。手に伝える振動の回数に使う */
export function hourTicksBetween(from: number, to: number): number {
  return Math.abs(Math.floor(to) - Math.floor(from));
}

/** 時刻を「18:40」の形にする。分は 10分単位に丸める */
export function formatHour(hour: number): string {
  const totalTens = Math.round(wrapHour(hour) * 6) % (24 * 6);
  const h = Math.floor(totalTens / 6);
  const m = (totalTens % 6) * 10;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
