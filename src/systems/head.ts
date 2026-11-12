import type { Object3D, Vector3 } from '@iwsdk/core';

/**
 * 頭の位置と向きの道具。音の聞き手（soundscape.ts）とパネルの置き場所（selector.ts、hint.ts）で使う。
 * 頭の行列の列は、X（右）、Y（上）、Z（後ろ）の向きなので、前は -Z になる
 */

/** 頭のワールドの位置、前の向き、上の向きを、渡した配列に書く。毎フレーム呼んでもオブジェクトを作らない */
export function readHeadPose(
  head: Object3D,
  position: Float32Array,
  forward: Float32Array,
  up: Float32Array,
): void {
  head.updateWorldMatrix(true, false);
  const e = head.matrixWorld.elements;
  position[0] = e[12];
  position[1] = e[13];
  position[2] = e[14];
  forward[0] = -e[8];
  forward[1] = -e[9];
  forward[2] = -e[10];
  up[0] = e[4];
  up[1] = e[5];
  up[2] = e[6];
}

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
  // 前の向き（-Z）を水平に直す
  let fx = -e[8];
  let fz = -e[10];
  const len = Math.hypot(fx, fz) || 1;
  fx /= len;
  fz /= len;
  const y = scratch.y - drop;
  object.position.set(scratch.x + fx * distance, y, scratch.z + fz * distance);
  object.lookAt(scratch.x, y, scratch.z);
}
