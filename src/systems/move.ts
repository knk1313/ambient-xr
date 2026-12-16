import { createSystem, InputComponent } from '@iwsdk/core';
import { clampToArea, moveStep } from '../interaction/move.js';
import { environment } from '../runtime/environment.js';
import { uiState } from '../runtime/ui-state.js';
import { beachHeight, forestHeight } from '../scene-assets/lib/layout.js';

const HANDS = ['left', 'right'] as const;

/**
 * コントローラーのスティックで歩く。左右どちらのスティックでも動ける。
 * 前後に倒すと、今見ている方向（カメラの向き）へ進み、横に倒すと横へ動く（回転はしない）。
 * 体（XR の原点）を動かし、高さは足元の地面に合わせる。計算は interaction/move.ts にある
 */
export class MoveSystem extends createSystem({}) {
  private place = environment.selection.place;

  update(delta: number): void {
    // 場所を切り替えたら、新しい場所の立ち位置（原点）に戻す。景色は原点の周りに作ってある
    const place = environment.selection.place;
    if (place !== this.place) {
      this.place = place;
      this.player.position.set(0, 0, 0);
      uiState.position[0] = uiState.position[1] = uiState.position[2] = 0;
    }
    if (this.world.session == null) return;
    let sx = 0;
    let sy = 0;
    for (const side of HANDS) {
      const axes = this.input.xr.gamepads[side]?.getAxesValues(InputComponent.Thumbstick);
      if (axes == null) continue;
      sx += axes.x;
      sy += axes.y;
    }
    if (sx === 0 && sy === 0) return;

    // 向きは、実際に画面を描いているカメラから読む。XR の間は、three.js が描くたびに
    // 頭の姿勢（体の向きを変えた分も含む）をそのまま入れるので、利用者に見えている向きと必ずそろう
    const e = this.world.camera.matrixWorld.elements;
    const [dx, dz] = moveStep(Math.max(-1, Math.min(1, sx)), Math.max(-1, Math.min(1, sy)), -e[8], -e[10], delta);
    if (dx === 0 && dz === 0) return;

    const origin = this.player.position;
    const [x, z] = clampToArea(place, origin.x + dx, origin.z + dz);
    origin.x = x;
    origin.z = z;
    origin.y = place === 'coast' ? beachHeight(x, z) : forestHeight(x, z);
    uiState.position[0] = x;
    uiState.position[1] = origin.y;
    uiState.position[2] = z;
  }
}
