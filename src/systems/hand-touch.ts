import { createSystem, Vector3 } from '@iwsdk/core';
import type { ImpactVoice } from '../audio/impact.js';
import { HAND_TOUCH, touchesGrass, waterTouch, type WaterTouchState } from '../interaction/hand-touch.js';
import { soundscape } from '../runtime/audio.js';
import { requestRipple, requestSpray } from '../runtime/effects.js';
import { environment } from '../runtime/environment.js';
import { uiState } from '../runtime/ui-state.js';
import { beachHeight, forestHeight, waterSurface } from '../scene-assets/lib/layout.js';
import { natureTouch, natureWetness } from '../scene-assets/lib/nature-material.js';
import { pulse } from './haptics.js';

const HANDS = ['left', 'right'] as const;

/**
 * 手で自然に触れる操作（コントローラーでもハンドトラッキングの手でも動く）。
 *
 * - 水：小川や海に手を入れると、波紋が広がり、しぶきが飛び、「ちゃぷっ」と鳴って震える。水の中で動かすと波紋が続き、
 *   手を出すとしずくが落ちる
 * - 葉と草：手の近くの葉と草は、手から離れる向きに押し分けられる（nature-material.ts のシェーダー）。
 *   雨で濡れた草を速くなでると、草のしずくが飛ぶ
 * 判定の計算は interaction/hand-touch.ts にある
 */
export class HandTouchSystem extends createSystem({}) {
  private readonly hand = [new Vector3(), new Vector3()];
  private readonly last = [new Vector3(), new Vector3()];
  private readonly water: WaterTouchState[] = [
    { inWater: false, lastX: 0, lastZ: 0 },
    { inWater: false, lastX: 0, lastZ: 0 },
  ];
  private readonly grassTimer = [0, 0];
  private voices: ImpactVoice[] | null = null;

  update(delta: number): void {
    const place = environment.selection.place;
    HANDS.forEach((side, h) => {
      const uniform = side === 'left' ? natureTouch.left : natureTouch.right;
      const source = this.world.session != null ? this.input.xr.getPrimaryInputSource(side) : null;
      if (source == null) {
        uniform.value.w = 0;
        this.water[h].inWater = false;
        return;
      }
      const p = this.hand[h];
      this.player.gripSpaces[side].getWorldPosition(p);
      uniform.value.set(p.x, p.y, p.z, 1);
      const speed = delta > 0 ? p.distanceTo(this.last[h]) / delta : 0;
      this.last[h].copy(p);

      const surface = waterSurface(place, p.x, p.z);
      const event = waterTouch(this.water[h], p.x, p.y, p.z, surface);
      if (event != null && surface != null) this.touchWater(h, source, event, p, surface, speed);

      // 濡れた草をなでると、しずくが飛ぶ
      this.grassTimer[h] -= delta;
      const ground = place === 'coast' ? beachHeight(p.x, p.z) : forestHeight(p.x, p.z);
      if (surface == null && natureWetness.value > 0.3 && this.grassTimer[h] <= 0 && touchesGrass(p.y, ground, speed)) {
        this.grassTimer[h] = HAND_TOUCH.grassInterval;
        requestSpray(p.x, p.y - 0.03, p.z, 3, 0.6);
        pulse(source, 0.05, 8);
      }
    });
  }

  private touchWater(
    h: number,
    source: XRInputSource,
    event: 'enter' | 'move' | 'exit',
    p: Vector3,
    surface: number,
    speed: number,
  ): void {
    const voice = this.voice(h);
    voice.setPosition(p.x, surface, p.z);
    if (event === 'enter') {
      uiState.waterTouches += 1;
      requestRipple(p.x, surface, p.z, HAND_TOUCH.enterRipple, 1);
      requestSpray(p.x, surface, p.z, 8, 1 + Math.min(1, speed));
      voice.hit(Math.min(1, 0.45 + speed * 0.3));
      pulse(source, 0.45, 35);
    } else if (event === 'move') {
      requestRipple(p.x, surface, p.z, HAND_TOUCH.moveRipple, 0.6);
      voice.hit(Math.min(0.5, 0.1 + speed * 0.15));
      pulse(source, 0.08, 10);
    } else {
      // 手を水から出すと、しずくが落ちる
      requestSpray(p.x, surface + 0.02, p.z, 5, 0.35);
      requestRipple(p.x, surface, p.z, HAND_TOUCH.moveRipple, 0.5);
    }
  }

  private voice(h: number): ImpactVoice {
    this.voices ??= [soundscape().createImpactVoice(51, 'splash'), soundscape().createImpactVoice(73, 'splash')];
    return this.voices[h];
  }
}
