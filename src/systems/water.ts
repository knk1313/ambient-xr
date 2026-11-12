import { createSystem } from '@iwsdk/core';
import { waterWaves } from '../scene-assets/lib/water.js';
import { wavePhases } from '../scene-assets/lib/wave-phase.js';

/**
 * 小川と海の水面の波を動かす（Issue #9、#10）。
 * 位相は64ビットで計算して 0〜2π に回してから渡し、何時間動かしても波がカクつかないようにする
 */
export class WaterSystem extends createSystem({}) {
  private seconds = 0;
  private readonly phases = [0, 0, 0];

  update(delta: number): void {
    this.seconds += delta;
    for (const wave of waterWaves) {
      wavePhases(this.seconds, wave.speed, wave.wavenumber, this.phases);
      for (let i = 0; i < wave.phases.length; i += 1) wave.phases[i].value = this.phases[i];
    }
  }
}
