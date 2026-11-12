import type { Object3D, Vector3 } from '@iwsdk/core';

/**
 * object を、頭の前の distance（m）先、目の高さから drop（m）下に置き、利用者の方を向ける。
 * 向きは水平だけにし、頭を上下に傾けていても、パネルは立ったまま前に出す。scratch は計算に使う作業用のベクトル
 */
export function placeInFront(
  object: Object3D,
  head: Object3D,
  scratch: Vector3,
  distance: number,
  drop: number,
): void {
  head.updateWorldMatrix(true, false);
  head.getWorldPosition(scratch);
  const e = head.matrixWorld.elements;
  // 頭の前は -Z。行列の3列目（Z軸）を反転し、水平に直す
  let fx = -e[8];
  let fz = -e[10];
  const len = Math.hypot(fx, fz) || 1;
  fx /= len;
  fz /= len;
  const y = scratch.y - drop;
  object.position.set(scratch.x + fx * distance, y, scratch.z + fz * distance);
  object.lookAt(scratch.x, y, scratch.z);
}
