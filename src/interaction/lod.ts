/**
 * 木の LOD（遠近で形を変える）の振り分けの計算。
 * 近いか遠いかを、境目で行ったり来たりしないよう、行きと帰りで少しずらした距離で決める（ヒステリシス）。
 * このディレクトリのファイルは @iwsdk/core に依存させない。Node だけで単体テストできるようにするため
 */

/** 前に近い側だった物が、近い側のままでいるか。near は境目の距離（m）、margin はずらす幅（m） */
export function staysNear(wasNear: boolean, distance: number, near: number, margin: number): boolean {
  return wasNear ? distance < near + margin : distance < near - margin;
}
