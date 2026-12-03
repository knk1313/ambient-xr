import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  createSystem,
  Points,
  PointsMaterial,
  Vector3,
} from '@iwsdk/core';
import type { ImpactVoice } from '../audio/impact.js';
import { hitsThisFrame, RAIN_CATCH } from '../interaction/rain-catch.js';
import { soundscape } from '../runtime/audio.js';
import { latestScene } from '../runtime/environment.js';
import { uiState } from '../runtime/ui-state.js';
import { pulse } from './haptics.js';

/** 同時に見えるしぶきの最大の数。雨が最も強く、両手を出しているときに足りる数にする */
const MAX_DROPLETS = 256;
/** しぶきにかかる重力（m/秒²） */
const GRAVITY = 9.8;
/** しぶきの色（RGB、0〜1）。加算で描くので、暗くするほど透けて消える */
const DROPLET_COLOR = [0.75, 0.82, 0.9] as const;
const HANDS = ['left', 'right'] as const;

/**
 * 雨を手で受ける。雨の中に手（コントローラーかハンドトラッキングの手）を出すと、
 * 当たった粒がはじけてしぶきが飛び、手の位置から「ぽつっ」と音が鳴り、コントローラーが小さく震える。
 *
 * 手に当たる粒の数は、雨の量から決める（interaction/rain-catch.ts）。しぶきは粒子の入れ物を init で作り、使い回す
 */
export class RainCatchSystem extends createSystem({}) {
  private geometry!: BufferGeometry;
  private positions!: Float32Array;
  private colors!: Float32Array;
  /** しぶきごとの速さ（x, y, z）と、残りの秒数 */
  private velocities!: Float32Array;
  private life!: Float32Array;
  private next = 0;
  private readonly hand = new Vector3();
  private readonly carry = { left: 0, right: 0 };
  private voices: Record<'left' | 'right', ImpactVoice> | null = null;

  init(): void {
    this.positions = new Float32Array(MAX_DROPLETS * 3);
    this.colors = new Float32Array(MAX_DROPLETS * 3);
    this.velocities = new Float32Array(MAX_DROPLETS * 3);
    this.life = new Float32Array(MAX_DROPLETS);
    this.geometry = new BufferGeometry();
    this.geometry.setAttribute('position', new BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new BufferAttribute(this.colors, 3));
    const material = new PointsMaterial({
      size: 0.012,
      vertexColors: true,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const points = new Points(this.geometry, material);
    points.name = 'RainCatch';
    points.frustumCulled = false;
    const entity = this.world.createTransformEntity(points, { persistent: true });
    this.cleanupFuncs.push(() => entity.dispose());
  }

  update(delta: number): void {
    const amount = latestScene.params.precipitation.amount;
    if (this.world.session != null && amount > 0) {
      for (const side of HANDS) this.catchRain(side, amount, delta);
    }
    this.moveDroplets(delta);
  }

  /** 片手に当たる粒を数え、しぶきと音と振動を出す */
  private catchRain(side: 'left' | 'right', amount: number, delta: number): void {
    const source = this.input.xr.getPrimaryInputSource(side);
    if (source == null) {
      this.carry[side] = 0;
      return;
    }
    this.player.gripSpaces[side].getWorldPosition(this.hand);
    const [hits, carry] = hitsThisFrame(amount, this.hand.y, delta, this.carry[side], Math.random());
    this.carry[side] = carry;
    if (hits === 0) return;

    const voice = this.voice(side);
    voice.setPosition(this.hand.x, this.hand.y, this.hand.z);
    for (let i = 0; i < hits; i += 1) {
      this.splash(this.hand);
      const { min, max } = RAIN_CATCH.hitLevel;
      voice.hit(min + (max - min) * Math.random());
    }
    pulse(source, RAIN_CATCH.haptic.intensity, RAIN_CATCH.haptic.ms);
    uiState.rainHits += hits;
  }

  /** 手ごとの音の経路。最初に雨が手に当たったときに作る */
  private voice(side: 'left' | 'right'): ImpactVoice {
    if (this.voices == null) {
      const engine = soundscape();
      this.voices = { left: engine.createImpactVoice(11), right: engine.createImpactVoice(29) };
    }
    return this.voices[side];
  }

  /** 1粒分のしぶきを、手の上から周りへ飛ばす */
  private splash(at: Vector3): void {
    const { side, up } = RAIN_CATCH.dropletSpeed;
    for (let n = 0; n < RAIN_CATCH.dropletsPerHit; n += 1) {
      const i = this.next;
      this.next = (this.next + 1) % MAX_DROPLETS;
      const a = Math.random() * Math.PI * 2;
      const s = side.min + (side.max - side.min) * Math.random();
      const o = i * 3;
      // 手の甲のどこかに当たったように、少し散らす
      this.positions[o] = at.x + (Math.random() - 0.5) * 0.06;
      this.positions[o + 1] = at.y + 0.02;
      this.positions[o + 2] = at.z + (Math.random() - 0.5) * 0.06;
      this.velocities[o] = Math.cos(a) * s;
      this.velocities[o + 1] = up.min + (up.max - up.min) * Math.random();
      this.velocities[o + 2] = Math.sin(a) * s;
      this.life[i] = RAIN_CATCH.dropletLifeSeconds;
    }
  }

  /** しぶきを重力で落とし、残りの秒数に合わせて薄くする */
  private moveDroplets(delta: number): void {
    let alive = false;
    for (let i = 0; i < MAX_DROPLETS; i += 1) {
      const o = i * 3;
      if (this.life[i] <= 0) {
        if (this.colors[o] === 0) continue;
        this.colors[o] = this.colors[o + 1] = this.colors[o + 2] = 0;
        alive = true;
        continue;
      }
      alive = true;
      this.life[i] -= delta;
      this.velocities[o + 1] -= GRAVITY * delta;
      this.positions[o] += this.velocities[o] * delta;
      this.positions[o + 1] += this.velocities[o + 1] * delta;
      this.positions[o + 2] += this.velocities[o + 2] * delta;
      const fade = Math.max(0, this.life[i] / RAIN_CATCH.dropletLifeSeconds);
      this.colors[o] = DROPLET_COLOR[0] * fade;
      this.colors[o + 1] = DROPLET_COLOR[1] * fade;
      this.colors[o + 2] = DROPLET_COLOR[2] * fade;
    }
    if (!alive) return;
    (this.geometry.attributes.position as BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.color as BufferAttribute).needsUpdate = true;
  }
}
