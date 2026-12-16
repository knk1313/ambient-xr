/**
 * 手で水と草に触れる操作の計算。
 *
 * 手が水面より下に入った瞬間に大きな波紋としぶき、水の中で手を動かすと一定の距離ごとに小さな波紋を出す。
 * 手が水から出るときは、しずくを落とす。濡れた草の中で手を速く動かすと、草のしずくが飛ぶ。
 * このディレクトリのファイルは @iwsdk/core に依存させない。Node だけで単体テストできるようにするため
 */

export const HAND_TOUCH = {
  /** 水の中で手を動かしたとき、この距離（m）ごとに波紋を出す */
  rippleSpacing: 0.08,
  /** 手が水に入った瞬間の波紋の大きさ（m）と、動かしたときの波紋の大きさ（m） */
  enterRipple: 0.45,
  moveRipple: 0.22,
  /** 手が地面からこの高さ（m）より下にあり、この速さ（m/秒）より速く動くと、草に触れたとみなす */
  grassHeight: 0.4,
  grassSpeed: 0.5,
  /** 草のしずくを飛ばす間隔（秒） */
  grassInterval: 0.09,
} as const;

export type TouchEvent = 'enter' | 'move' | 'exit' | null;

/** 片手の水の状態。前のフレームに水の中にいたかと、最後に波紋を出した位置 */
export interface WaterTouchState {
  inWater: boolean;
  lastX: number;
  lastZ: number;
}

/**
 * 手の位置（x, y, z）と、その位置の水面の高さ（水がなければ null）から、このフレームの出来事を返し、状態を進める
 */
export function waterTouch(state: WaterTouchState, x: number, y: number, z: number, surface: number | null): TouchEvent {
  const inWater = surface != null && y < surface;
  if (inWater && !state.inWater) {
    state.inWater = true;
    state.lastX = x;
    state.lastZ = z;
    return 'enter';
  }
  if (!inWater && state.inWater) {
    state.inWater = false;
    return 'exit';
  }
  if (inWater && Math.hypot(x - state.lastX, z - state.lastZ) >= HAND_TOUCH.rippleSpacing) {
    state.lastX = x;
    state.lastZ = z;
    return 'move';
  }
  return null;
}

/** 手が草に触れているか。groundY は足元の地面の高さ（m）、speed は手の速さ（m/秒） */
export function touchesGrass(handY: number, groundY: number, speed: number): boolean {
  return handY - groundY < HAND_TOUCH.grassHeight && handY > groundY - 0.05 && speed > HAND_TOUCH.grassSpeed;
}
