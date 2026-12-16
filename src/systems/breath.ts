import { createSystem, Vector3 } from '@iwsdk/core';
import { type BreathState, breathStep } from '../interaction/breath.js';
import { breath } from '../runtime/breath.js';
import { uiState } from '../runtime/ui-state.js';

/**
 * 呼吸に合わせる。両手をゆっくり持ち上げる（息を吸う）と風と波が強まり、下ろす（吐く）と静まる。
 * 両手の平均の高さを、頭からの高さで測る。計算は interaction/breath.ts にある
 */
export class BreathSystem extends createSystem({}) {
  private readonly state: BreathState = { raw: 0, gust: 0 };
  private readonly left = new Vector3();
  private readonly right = new Vector3();
  private readonly head = new Vector3();
  private lastHeight: number | null = null;

  update(delta: number): void {
    let height: number | null = null;
    const session = this.world.session;
    if (session != null && this.input.xr.getPrimaryInputSource('left') && this.input.xr.getPrimaryInputSource('right')) {
      this.player.gripSpaces.left.getWorldPosition(this.left);
      this.player.gripSpaces.right.getWorldPosition(this.right);
      this.player.head.getWorldPosition(this.head);
      height = (this.left.y + this.right.y) / 2 - this.head.y;
    }
    const speed = height != null && this.lastHeight != null && delta > 0 ? (height - this.lastHeight) / delta : 0;
    this.lastHeight = height;
    breath.gust = breathStep(this.state, height != null, speed, delta);
    uiState.breathGust = breath.gust;
  }
}
