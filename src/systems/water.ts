import { createSystem } from '@iwsdk/core';
import { waterTime } from '../scene-assets/lib/water.js';

/** 小川と海の水面の波を動かす（Issue #9、#10） */
export class WaterSystem extends createSystem({}) {
  update(delta: number): void {
    waterTime.value += delta;
  }
}
