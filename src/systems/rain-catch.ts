import {
  AdditiveBlending,
  Color,
  createSystem,
  DynamicDrawUsage,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  RingGeometry,
  Vector3,
} from '@iwsdk/core';
import type { ImpactVoice } from '../audio/impact.js';
import { hitsThisFrame, RAIN_CATCH } from '../interaction/rain-catch.js';
import { soundscape } from '../runtime/audio.js';
import { sprayRequests } from '../runtime/effects.js';
import { latestScene } from '../runtime/environment.js';
import { uiState } from '../runtime/ui-state.js';
import { pulse } from './haptics.js';

/** 同時に見える水の粒（落ちてくる粒、しぶき、手の上の水滴）の最大の数 */
const MAX_DROPS = 480;
/** 同時に広がる輪の最大の数 */
const MAX_CROWNS = 48;
/** 水の粒にかかる重力（m/秒²） */
const GRAVITY = 9.8;
/** 速く飛ぶ粒は、1フレームの間に動く長さだけ伸ばして描く（動きのぶれ）。その割合 */
const STREAK = 1 / 72;
/** 輪の色（加算で描く。暗くするほど透けて消える） */
const CROWN_COLOR = new Color(0.55, 0.62, 0.7);
const HANDS = ['left', 'right'] as const;
const UP = new Vector3(0, 1, 0);

/** 粒の種類。落ちてくる粒は手に届くとはじけ、しぶきは重力で飛び、水滴は手について伝う */
const enum Kind {
  None = 0,
  Incoming = 1,
  Spray = 2,
  Bead = 3,
}

const rand = (r: { min: number; max: number }) => r.min + (r.max - r.min) * Math.random();

/**
 * 雨を手で受ける。雨の中に手（コントローラーかハンドトラッキングの手）を出すと、
 * 粒が上から落ちてきて手に当たり、王冠のような輪が広がって、大小のしぶきが弧を描いて飛ぶ。
 * 一部の粒は水滴になって手の上に残り、ゆっくり伝って消える。当たった瞬間に、手の位置から「ぽつっ」と音が鳴り、
 * コントローラーが小さく震える。
 *
 * 手に当たる粒の数は、雨の量から決める（interaction/rain-catch.ts）。
 * 粒は光を映す小さな球をインスタンスで描き、飛ぶ向きに伸ばして動きのぶれを出す。入れ物は init で作って使い回す
 */
export class RainCatchSystem extends createSystem({}) {
  private drops!: InstancedMesh;
  private crowns!: InstancedMesh;
  /** 粒ごとの種類、位置、速さ、半径、残りの秒数、最初の秒数、手と手の上の位置（水滴だけ） */
  private kind!: Uint8Array;
  private pos!: Float32Array;
  private vel!: Float32Array;
  private radius!: Float32Array;
  private life!: Float32Array;
  private span!: Float32Array;
  private hand!: Uint8Array;
  private offset!: Float32Array;
  /** 輪ごとの位置と、経った秒数（負なら使っていない） */
  private crownPos!: Float32Array;
  private crownAge!: Float32Array;
  private nextDrop = 0;
  /** 空の明るさ（0〜1）。輪は光を受けない素材なので、夜は暗くする */
  private light = 1;
  private nextCrown = 0;
  private readonly hands = [new Vector3(), new Vector3()];
  private readonly carry = { left: 0, right: 0 };
  private voices: Record<'left' | 'right', ImpactVoice> | null = null;
  private readonly matrix = new Matrix4();
  private readonly quat = new Quaternion();
  private readonly dir = new Vector3();
  private readonly at = new Vector3();
  private readonly scale = new Vector3();
  private readonly color = new Color();
  private readonly flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

  init(): void {
    this.kind = new Uint8Array(MAX_DROPS);
    this.pos = new Float32Array(MAX_DROPS * 3);
    this.vel = new Float32Array(MAX_DROPS * 3);
    this.radius = new Float32Array(MAX_DROPS);
    this.life = new Float32Array(MAX_DROPS);
    this.span = new Float32Array(MAX_DROPS);
    this.hand = new Uint8Array(MAX_DROPS);
    this.offset = new Float32Array(MAX_DROPS * 3);
    this.crownPos = new Float32Array(MAX_CROWNS * 3);
    this.crownAge = new Float32Array(MAX_CROWNS).fill(-1);

    // 水の粒：周りの景色を映す、つややかで少し透ける球
    const water = new MeshStandardMaterial({
      color: 0xe6f2ff,
      roughness: 0.04,
      metalness: 0.2,
      transparent: true,
      opacity: 0.82,
      envMapIntensity: 2.2,
      depthWrite: false,
    });
    this.drops = new InstancedMesh(new IcosahedronGeometry(1, 1), water, MAX_DROPS);
    this.drops.instanceMatrix.setUsage(DynamicDrawUsage);
    this.drops.count = 0;
    this.drops.frustumCulled = false;
    this.drops.name = 'RainCatchDrops';

    // 当たったところに広がる輪。加算で描き、色を暗くして消す
    const crown = new MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.crowns = new InstancedMesh(new RingGeometry(0.72, 1, 28), crown, MAX_CROWNS);
    this.crowns.instanceMatrix.setUsage(DynamicDrawUsage);
    this.crowns.count = 0;
    this.crowns.frustumCulled = false;
    this.crowns.name = 'RainCatchCrowns';
    this.color.setRGB(0, 0, 0);
    for (let i = 0; i < MAX_CROWNS; i += 1) this.crowns.setColorAt(i, this.color);

    for (const mesh of [this.drops, this.crowns]) {
      const entity = this.world.createTransformEntity(mesh, { persistent: true });
      this.cleanupFuncs.push(() => entity.dispose());
    }
  }

  update(delta: number): void {
    const amount = latestScene.params.precipitation.amount;
    const [hr, hg, hb] = latestScene.params.sky.horizon;
    this.light = Math.min(1, 0.06 + (0.2126 * hr + 0.7152 * hg + 0.0722 * hb) * 1.7);
    const active = this.world.session != null;
    HANDS.forEach((side, h) => {
      const source = active ? this.input.xr.getPrimaryInputSource(side) : null;
      if (source == null) {
        this.carry[side] = 0;
        return;
      }
      this.player.gripSpaces[side].getWorldPosition(this.hands[h]);
      if (amount > 0) this.catchRain(side, h, amount, delta);
    });
    this.serveSprayRequests();
    this.moveDrops(delta);
    this.growCrowns(delta);
  }

  /** 片手に当たる粒を数え、手の上から落ちてくる粒を作る。はじけるのは手に届いたとき */
  private catchRain(side: 'left' | 'right', h: number, amount: number, delta: number): void {
    const at = this.hands[h];
    const [hits, carry] = hitsThisFrame(amount, at.y, delta, this.carry[side], Math.random());
    this.carry[side] = carry;
    const { height, speed } = RAIN_CATCH.incoming;
    const spread = RAIN_CATCH.bead.spread;
    for (let n = 0; n < hits; n += 1) {
      const i = this.take();
      const ox = (Math.random() - 0.5) * spread * 2;
      const oz = (Math.random() - 0.5) * spread * 2;
      // 手の上の当たる位置を offset に覚えておき、手が動いてもそこへ落ちるようにする
      this.offset.set([ox, 0.015, oz], i * 3);
      this.pos.set([at.x + ox, at.y + height * (0.7 + 0.3 * Math.random()), at.z + oz], i * 3);
      this.vel.set([0, -speed, 0], i * 3);
      this.kind[i] = Kind.Incoming;
      this.hand[i] = h;
      this.radius[i] = 0.0016 + Math.random() * 0.0008;
      this.life[i] = this.span[i] = 1;
    }
  }

  /** 使っていない粒の番号を返す。足りないときは古いものから使い回す */
  private take(): number {
    const i = this.nextDrop;
    this.nextDrop = (this.nextDrop + 1) % MAX_DROPS;
    return i;
  }

  /** 粒が手に届いた。輪を広げ、しぶきを飛ばし、水滴を残し、音と振動を出す */
  private impact(i: number): void {
    const h = this.hand[i];
    const o = i * 3;
    const x = this.pos[o];
    const y = this.pos[o + 1];
    const z = this.pos[o + 2];
    this.kind[i] = Kind.None;

    const c = this.nextCrown;
    this.nextCrown = (this.nextCrown + 1) % MAX_CROWNS;
    this.crownPos.set([x, y + 0.002, z], c * 3);
    this.crownAge[c] = 0;

    this.spray(x, y, z, Math.round(rand(RAIN_CATCH.dropletsPerHit)), 1);

    const bead = RAIN_CATCH.bead;
    if (Math.random() < bead.chance) {
      const j = this.take();
      this.kind[j] = Kind.Bead;
      this.hand[j] = h;
      this.offset.set([x - this.hands[h].x, y - this.hands[h].y + 0.002, z - this.hands[h].z], j * 3);
      this.vel.set([0, 0, 0], j * 3);
      this.radius[j] = rand(bead.radius);
      this.life[j] = this.span[j] = rand(bead.seconds);
    }

    const sideName = HANDS[h];
    const voice = this.voice(sideName);
    voice.setPosition(x, y, z);
    voice.hit(rand(RAIN_CATCH.hitLevel));
    const source = this.input.xr.getPrimaryInputSource(sideName);
    if (source != null) pulse(source, RAIN_CATCH.haptic.intensity, RAIN_CATCH.haptic.ms);
    uiState.rainHits += 1;
  }

  /** (x, y, z) から、count 粒のしぶきを周りへ飛ばす。power は飛ぶ速さの倍率。小さい粒ほど速く遠くへ飛ぶ */
  private spray(x: number, y: number, z: number, count: number, power: number): void {
    const { side, up } = RAIN_CATCH.dropletSpeed;
    for (let n = 0; n < count; n += 1) {
      const j = this.take();
      const a = Math.random() * Math.PI * 2;
      const t = Math.random();
      const s = (side.min + (side.max - side.min) * t) * power;
      const r = RAIN_CATCH.dropletRadius.max - (RAIN_CATCH.dropletRadius.max - RAIN_CATCH.dropletRadius.min) * t;
      const o = j * 3;
      this.pos[o] = x + Math.cos(a) * 0.004;
      this.pos[o + 1] = y + 0.003;
      this.pos[o + 2] = z + Math.sin(a) * 0.004;
      this.vel[o] = Math.cos(a) * s;
      this.vel[o + 1] = rand(up) * (0.7 + 0.3 * (1 - t)) * power;
      this.vel[o + 2] = Math.sin(a) * s;
      this.kind[j] = Kind.Spray;
      this.radius[j] = r;
      this.life[j] = this.span[j] = rand(RAIN_CATCH.dropletLifeSeconds);
    }
  }

  /** ほかの操作（手で水に触れる、石が水に落ちる、濡れた草をなでる）から頼まれたしぶきを飛ばす */
  private serveSprayRequests(): void {
    const q = sprayRequests;
    for (let r = 0; r < q.count; r += 1) {
      const o = r * 5;
      this.spray(q.data[o], q.data[o + 1], q.data[o + 2], Math.round(q.data[o + 3]), q.data[o + 4]);
    }
    q.count = 0;
  }

  /** 手ごとの音の経路。最初に雨が手に当たったときに作る */
  private voice(side: 'left' | 'right'): ImpactVoice {
    if (this.voices == null) {
      const engine = soundscape();
      this.voices = { left: engine.createImpactVoice(11), right: engine.createImpactVoice(29) };
    }
    return this.voices[side];
  }

  /** 粒を動かし、インスタンスの行列に書く。生きている粒だけを前に詰めて描く */
  private moveDrops(delta: number): void {
    let count = 0;
    for (let i = 0; i < MAX_DROPS; i += 1) {
      const k = this.kind[i];
      if (k === Kind.None) continue;
      const o = i * 3;
      if (k === Kind.Incoming) {
        const hand = this.hands[this.hand[i]];
        const targetY = hand.y + this.offset[o + 1];
        // 手が動いても、手の上の決めた位置へ落ちるよう、横の位置は手に合わせる
        this.pos[o] = hand.x + this.offset[o];
        this.pos[o + 2] = hand.z + this.offset[o + 2];
        this.pos[o + 1] += this.vel[o + 1] * delta;
        if (this.pos[o + 1] <= targetY) {
          this.pos[o + 1] = targetY;
          this.impact(i);
          continue;
        }
      } else if (k === Kind.Spray) {
        this.life[i] -= delta;
        if (this.life[i] <= 0) {
          this.kind[i] = Kind.None;
          continue;
        }
        this.vel[o + 1] -= GRAVITY * delta;
        this.pos[o] += this.vel[o] * delta;
        this.pos[o + 1] += this.vel[o + 1] * delta;
        this.pos[o + 2] += this.vel[o + 2] * delta;
      } else {
        this.life[i] -= delta;
        if (this.life[i] <= 0) {
          this.kind[i] = Kind.None;
          continue;
        }
        // 手の上の水滴は、手に付いたまま少しずつ下へ伝う
        const hand = this.hands[this.hand[i]];
        this.offset[o + 1] -= 0.006 * delta;
        this.pos[o] = hand.x + this.offset[o];
        this.pos[o + 1] = hand.y + this.offset[o + 1];
        this.pos[o + 2] = hand.z + this.offset[o + 2];
      }
      this.writeDrop(count, i);
      count += 1;
    }
    this.drops.count = count;
    if (count > 0) this.drops.instanceMatrix.needsUpdate = true;
  }

  /** n 番目のインスタンスに、粒 i の形を書く。速い粒は動く向きに伸ばし、消える前に小さくする */
  private writeDrop(n: number, i: number): void {
    const o = i * 3;
    const vx = this.vel[o];
    const vy = this.vel[o + 1];
    const vz = this.vel[o + 2];
    const speed = Math.hypot(vx, vy, vz);
    const fade = Math.min(1, (this.life[i] / this.span[i]) * 3);
    const r = this.radius[i] * (0.35 + 0.65 * fade);
    if (speed > 1e-3) {
      this.dir.set(vx / speed, vy / speed, vz / speed);
      this.quat.setFromUnitVectors(UP, this.dir);
    } else {
      this.quat.identity();
    }
    const stretch = Math.max(1, (speed * STREAK) / (2 * r) + 1);
    // 手の上の水滴は、少しつぶれた半球のような形にする
    const flatten = this.kind[i] === Kind.Bead ? 0.6 : 1;
    this.scale.set(r, r * stretch * flatten, r);
    this.at.set(this.pos[o], this.pos[o + 1], this.pos[o + 2]);
    this.matrix.compose(this.at, this.quat, this.scale);
    this.drops.setMatrixAt(n, this.matrix);
  }

  /** 輪を広げながら薄くする */
  private growCrowns(delta: number): void {
    const { radius, seconds } = RAIN_CATCH.crown;
    let any = false;
    let count = 0;
    for (let c = 0; c < MAX_CROWNS; c += 1) {
      if (this.crownAge[c] < 0) continue;
      this.crownAge[c] += delta;
      const t = this.crownAge[c] / seconds;
      if (t >= 1) {
        this.crownAge[c] = -1;
        continue;
      }
      any = true;
      // 最初に速く広がり、だんだん遅くなる
      const r = radius * (0.2 + 0.8 * (1 - (1 - t) ** 2));
      this.at.set(this.crownPos[c * 3], this.crownPos[c * 3 + 1], this.crownPos[c * 3 + 2]);
      this.scale.set(r, r, r);
      this.matrix.compose(this.at, this.flat, this.scale);
      this.crowns.setMatrixAt(count, this.matrix);
      const fade = 1 - t;
      this.color.copy(CROWN_COLOR).multiplyScalar(fade * fade * this.light);
      this.crowns.setColorAt(count, this.color);
      count += 1;
    }
    this.crowns.count = count;
    if (any) {
      this.crowns.instanceMatrix.needsUpdate = true;
      if (this.crowns.instanceColor) this.crowns.instanceColor.needsUpdate = true;
    }
  }
}
