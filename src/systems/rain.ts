import {
  BufferAttribute,
  BufferGeometry,
  createSystem,
  LineBasicMaterial,
  LineSegments,
  Vector3,
} from '@iwsdk/core';
import { latestScene } from '../runtime/environment.js';

/** 雨の量が 1 のときの雨粒の数。Quest で 72fps を保てる数にする */
const MAX_DROPS = 2400;
/** 雨粒を降らせる範囲。利用者の頭の周りの半径（m）と、降り始める高さ（m） */
const AREA_RADIUS = 12;
const TOP_HEIGHT = 14;
/** 落ちる速さ（m/秒）の範囲と、雨粒の筋の長さ（m） */
const FALL_SPEED = { min: 8, max: 11 } as const;
const STREAK_LENGTH = 0.35;
/** 風の強さが 1 のときの、横に流される速さ（m/秒）。風は東（+X）に向かって吹く */
const WIND_SPEED = 4;

/**
 * 雨粒を、利用者の頭の周りに線で降らせる（Issue #8）。
 *
 * 粒の数は風景のパラメーターの雨の量に合わせ、描く範囲（drawRange）で増減する。
 * 位置の配列は init で一度だけ作り、update では書き換えるだけにする。
 */
export class RainSystem extends createSystem({}) {
  private geometry!: BufferGeometry;
  private positions!: Float32Array;
  private drops!: Float32Array; // x, y, z, speed の4つずつ
  private head!: Vector3;

  init(): void {
    this.head = new Vector3();
    this.positions = new Float32Array(MAX_DROPS * 2 * 3);
    this.drops = new Float32Array(MAX_DROPS * 4);
    this.geometry = new BufferGeometry();
    this.geometry.setAttribute('position', new BufferAttribute(this.positions, 3));
    this.geometry.setDrawRange(0, 0);
    const material = new LineBasicMaterial({
      color: 0xc8d4e0,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      fog: true,
    });
    const lines = new LineSegments(this.geometry, material);
    lines.name = 'Rain';
    lines.frustumCulled = false;
    for (let i = 0; i < MAX_DROPS; i += 1) {
      this.respawn(i, Math.random() * TOP_HEIGHT);
    }
    const entity = this.world.createTransformEntity(lines, { persistent: true });
    this.cleanupFuncs.push(() => entity.dispose());
  }

  update(delta: number): void {
    const { amount } = latestScene.params.precipitation;
    const active = Math.floor(amount * MAX_DROPS);
    this.geometry.setDrawRange(0, active * 2);
    if (active === 0) return;

    this.player.head.getWorldPosition(this.head);
    const wind = latestScene.params.wind * WIND_SPEED;
    const d = this.drops;
    const p = this.positions;
    for (let i = 0; i < active; i += 1) {
      const o = i * 4;
      const speed = d[o + 3];
      d[o] += wind * delta;
      d[o + 1] -= speed * delta;
      if (d[o + 1] < 0 || Math.abs(d[o] - this.head.x) > AREA_RADIUS) {
        this.respawn(i, TOP_HEIGHT);
      }
      // 筋は、落ちる向き（風で傾く）に沿って上に伸ばす
      const v = i * 6;
      p[v] = d[o];
      p[v + 1] = d[o + 1];
      p[v + 2] = d[o + 2];
      p[v + 3] = d[o] - (wind / speed) * STREAK_LENGTH;
      p[v + 4] = d[o + 1] + STREAK_LENGTH;
      p[v + 5] = d[o + 2];
    }
    // 降っている粒の分だけを GPU に送る（1粒は線の2点 × xyz で6つの値）
    const position = this.geometry.attributes.position as BufferAttribute;
    position.clearUpdateRanges();
    position.addUpdateRange(0, active * 6);
    position.needsUpdate = true;
  }

  /** i 番目の雨粒を、頭の周りの円の中の、高さ y に置き直す */
  private respawn(i: number, y: number): void {
    const r = AREA_RADIUS * Math.sqrt(Math.random());
    const a = Math.random() * Math.PI * 2;
    const o = i * 4;
    this.drops[o] = this.head.x + Math.cos(a) * r;
    this.drops[o + 1] = y;
    this.drops[o + 2] = this.head.z + Math.sin(a) * r;
    this.drops[o + 3] = FALL_SPEED.min + Math.random() * (FALL_SPEED.max - FALL_SPEED.min);
  }
}
