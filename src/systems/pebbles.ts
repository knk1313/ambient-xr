import {
  createSystem,
  type Entity,
  Grabbed,
  OneHandGrabbable,
  PhysicsBody,
  PhysicsManipulation,
  PhysicsShape,
  PhysicsShapeType,
  PhysicsState,
  PhysicsSystem,
  Quaternion,
  Vector3,
} from '@iwsdk/core';
import type { ImpactVoice } from '../audio/impact.js';
import type { Place } from '../environment/state.js';
import { PEBBLE_WATER, skipVelocity } from '../interaction/pebble.js';
import { soundscape } from '../runtime/audio.js';
import { requestRipple, requestSpray } from '../runtime/effects.js';
import { environment } from '../runtime/environment.js';
import { pebblePositions } from '../runtime/pebbles.js';
import { uiState } from '../runtime/ui-state.js';
import { createPebble } from '../scene-assets/forest.scene-asset.js';
import { beachHeight, forestHeight, waterSurface } from '../scene-assets/lib/layout.js';
import { createGroundCollider } from '../scene-assets/terrain.scene-asset.js';

/** 場所ごとの小石の置き場所（x, z）。足元に3つと、水辺の近くに3つ。小川の土手の斜面には置かない（転がって落ちる） */
const SPOTS: Record<Place, [number, number][]> = {
  forest: [[0.5, -1.0], [0.8, -1.35], [-0.6, -1.15], [1.5, -3.3], [-1.2, -3.2], [0.2, -3.5]],
  coast: [[-1.0, -0.8], [-1.4, -1.15], [-0.7, -1.45], [-5.0, 0.5], [-5.6, -1.0], [-6.1, 1.5]],
};
const PLACES: Place[] = ['forest', 'coast'];
/** 使わない場所の地面の当たり判定を、どけておく位置 */
const AWAY = [0, -200, 0] as const;
const IDENTITY = new Quaternion();

interface Pebble {
  entity: Entity;
  spot: number;
  skips: number;
  /** 沈んでから戻すまでの残り秒数。沈んでいなければ負 */
  sunk: number;
  /** 水の中にいるか（跳ねた直後に、同じ水面で二度数えないため） */
  wet: boolean;
  /**
   * 水の判定を休む残りの秒数。石を置き直す命令は、次に物理とやり取りするときに届くので、
   * 届くまでの間に古い位置で水に入ったとみなさないようにする
   */
  grace: number;
}

/** 石を置き直した後と、跳ねた後に、水の判定を休む秒数 */
const GRACE_SECONDS = { reset: 0.5, skip: 0.12 } as const;

/**
 * 拾って投げる小石。コントローラーの握り（グリップ）か、手のピンチでつかめる（OneHandGrabbable）。
 * 石は物理（Havok）で転がり、離すと手の速さのまま飛ぶ。水面に速く浅く当たると跳ね（水切り）、
 * 遅いと「ちゃぷっ」と沈んで、しばらくすると元の場所に戻る。跳ね方の計算は interaction/pebble.ts にある
 */
export class PebbleSystem extends createSystem({}) {
  private pebbles: Pebble[] = [];
  private colliders = new Map<Place, Entity>();
  private place: Place | null = null;
  private physics: PhysicsSystem | null = null;
  private voice: ImpactVoice | null = null;
  private readonly p = new Vector3();

  init(): void {
    for (const place of PLACES) {
      const entity = this.world.createTransformEntity(createGroundCollider(place), { persistent: true });
      entity.addComponent(PhysicsBody, { state: PhysicsState.Static });
      entity.addComponent(PhysicsShape, { shape: PhysicsShapeType.TriMesh, friction: 0.8, restitution: 0.1 });
      this.colliders.set(place, entity);
    }
    const count = SPOTS.forest.length;
    for (let i = 0; i < count; i += 1) {
      const entity = this.world.createTransformEntity(createPebble(700 + i * 13), { persistent: true });
      // 回転はすぐ止め、ゆるい斜面を転がり続けて水に落ちないようにする（平たい石は、球のようには転がらない）
      entity.addComponent(PhysicsBody, { state: PhysicsState.Dynamic, angularDamping: 4, linearDamping: 0.05 });
      // 当たり判定は石の形を包む凸包にする。球だと、平たい石がゆるい斜面を転がって水に落ちる
      entity.addComponent(PhysicsShape, {
        shape: PhysicsShapeType.ConvexHull,
        density: 2600,
        friction: 0.7,
        restitution: 0.25,
      });
      entity.addComponent(OneHandGrabbable, {});
      this.pebbles.push({ entity, spot: i, skips: 0, sunk: -1, wet: false, grace: GRACE_SECONDS.reset });
    }
    pebblePositions.count = count;
    PebbleSystem.throwPebble = (i, at, v) => {
      const pebble = this.pebbles[i];
      if (pebble == null || this.physics == null) return;
      pebble.sunk = -1;
      pebble.skips = 0;
      pebble.wet = false;
      pebble.grace = GRACE_SECONDS.skip;
      this.physics.setBodyTransform(pebble.entity, { position: at, quaternion: IDENTITY }, { resetVelocity: false });
      pebble.entity.addComponent(PhysicsManipulation, { linearVelocity: v });
    };
    this.cleanupFuncs.push(() => {
      PebbleSystem.throwPebble = null;
    });
    this.cleanupFuncs.push(() => {
      for (const p of this.pebbles) p.entity.dispose();
      for (const c of this.colliders.values()) c.dispose();
    });
  }

  update(delta: number): void {
    this.physics ??= this.world.getSystem(PhysicsSystem) ?? null;
    const place = environment.selection.place;
    if (place !== this.place) this.moveTo(place);
    this.pebbles.forEach((pebble, i) => {
      const obj = pebble.entity.object3D;
      if (obj == null) return;
      obj.getWorldPosition(this.p);
      pebblePositions.data[i * 3] = this.p.x;
      pebblePositions.data[i * 3 + 1] = this.p.y;
      pebblePositions.data[i * 3 + 2] = this.p.z;
      if (pebble.entity.hasComponent(Grabbed)) {
        pebble.skips = 0;
        pebble.sunk = -1;
        pebble.wet = false;
        return;
      }
      if (pebble.sunk >= 0) {
        pebble.sunk -= delta;
        if (pebble.sunk < 0) this.reset(pebble, place);
        return;
      }
      if (this.p.y < -6) {
        this.reset(pebble, place);
        return;
      }
      if (pebble.grace > 0) {
        pebble.grace -= delta;
        return;
      }
      this.checkWater(pebble, place);
    });
  }

  /** 水面より下に入った石を、跳ねさせるか沈める */
  private checkWater(pebble: Pebble, place: Place): void {
    const surface = waterSurface(place, this.p.x, this.p.z);
    const under = surface != null && this.p.y < surface;
    if (!under || surface == null) {
      pebble.wet = false;
      return;
    }
    if (pebble.wet) return;
    pebble.wet = true;
    const v = pebble.entity.getVectorView(PhysicsBody, '_linearVelocity');
    const next = skipVelocity(v[0], v[1], v[2], pebble.skips);
    const voice = this.splashVoice();
    voice.setPosition(this.p.x, surface, this.p.z);
    if (next != null) {
      // 水切り：水面の上に戻し、上向きの速さを与える
      pebble.skips += 1;
      uiState.pebbleSkips += 1;
      this.physics?.setBodyTransform(pebble.entity, { position: [this.p.x, surface + 0.02, this.p.z], quaternion: IDENTITY }, { resetVelocity: false });
      pebble.entity.addComponent(PhysicsManipulation, { linearVelocity: next });
      pebble.wet = false;
      pebble.grace = GRACE_SECONDS.skip;
      requestRipple(this.p.x, surface, this.p.z, 0.3, 0.8);
      requestSpray(this.p.x, surface, this.p.z, 4, 0.8);
      voice.hit(0.35);
    } else {
      // 沈む。しばらく沈めておき、元の場所に戻す
      requestRipple(this.p.x, surface, this.p.z, 0.5, 1);
      requestSpray(this.p.x, surface, this.p.z, 9, 1.2);
      voice.hit(0.7);
      pebble.sunk = PEBBLE_WATER.respawnSeconds;
      uiState.pebbleSinks += 1;
      uiState.pebbleSinkAt[0] = this.p.x;
      uiState.pebbleSinkAt[1] = this.p.y;
      uiState.pebbleSinkAt[2] = this.p.z;
      this.physics?.setBodyTransform(pebble.entity, { position: [this.p.x, surface - 1.5, this.p.z], quaternion: IDENTITY });
    }
  }

  /** 場所を切り替えたら、その場所の地面の当たり判定を置き、石を拾える場所に並べ直す */
  private moveTo(place: Place): void {
    if (this.physics == null) return;
    this.place = place;
    for (const [p, collider] of this.colliders) {
      this.physics.setBodyTransform(collider, { position: p === place ? [0, 0, 0] : AWAY, quaternion: IDENTITY });
    }
    for (const pebble of this.pebbles) this.reset(pebble, place);
  }

  /** 石を元の場所に戻す */
  private reset(pebble: Pebble, place: Place): void {
    const [x, z] = SPOTS[place][pebble.spot];
    const y = (place === 'coast' ? beachHeight(x, z) : forestHeight(x, z)) + 0.08;
    pebble.skips = 0;
    pebble.sunk = -1;
    pebble.wet = false;
    pebble.grace = GRACE_SECONDS.reset;
    this.physics?.setBodyTransform(pebble.entity, { position: [x, y, z], quaternion: IDENTITY });
  }

  /**
   * 開発中の確かめ用：i 番目の石を (x, y, z) に置き、速さ (vx, vy, vz) で投げる（window.ambient.throwPebble）。
   * 実機では、手で握って投げる
   */
  static throwPebble: ((i: number, at: [number, number, number], v: [number, number, number]) => void) | null = null;

  private splashVoice(): ImpactVoice {
    this.voice ??= soundscape().createImpactVoice(91, 'splash');
    return this.voice;
  }
}
