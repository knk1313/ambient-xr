import { AdditiveBlending, Color, createSystem, DynamicDrawUsage, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, RingGeometry, Vector3 } from '@iwsdk/core';
import { rippleRequests } from '../runtime/effects.js';
import { latestScene } from '../runtime/environment.js';

/** 同時に広がる輪の最大の数。1つの波紋は、少し遅れて広がる2つの輪でできている */
const MAX_RINGS = 64;
/** 1つの輪が広がりきるまでの秒数と、2つ目の輪の遅れ（秒） */
const SECONDS = 1.1;
const SECOND_RING_DELAY = 0.18;
const RING_COLOR = new Color(0.4, 0.45, 0.5);

/**
 * 手や石が水に触れたときの波紋を描く（頼みは runtime/effects.ts）。
 * 輪は加算で描き、広がるほど薄くする。光を受けない素材なので、空の明るさに合わせて夜は暗くする
 */
export class RippleSystem extends createSystem({}) {
  private rings!: InstancedMesh;
  /** 輪ごとの x, y, z, 最後の半径, 強さ, 経った秒数（負なら始まる前、使っていなければ -99） */
  private state!: Float32Array;
  private next = 0;
  private readonly matrix = new Matrix4();
  private readonly flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
  private readonly at = new Vector3();
  private readonly scale = new Vector3();
  private readonly color = new Color();

  init(): void {
    this.state = new Float32Array(MAX_RINGS * 6);
    for (let i = 0; i < MAX_RINGS; i += 1) this.state[i * 6 + 5] = -99;
    this.rings = new InstancedMesh(
      new RingGeometry(0.9, 1, 40),
      new MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: AdditiveBlending, depthWrite: false }),
      MAX_RINGS,
    );
    this.rings.instanceMatrix.setUsage(DynamicDrawUsage);
    this.rings.count = 0;
    this.rings.frustumCulled = false;
    this.rings.name = 'TouchRipples';
    this.color.setRGB(0, 0, 0);
    for (let i = 0; i < MAX_RINGS; i += 1) this.rings.setColorAt(i, this.color);
    const entity = this.world.createTransformEntity(this.rings, { persistent: true });
    this.cleanupFuncs.push(() => entity.dispose());
  }

  update(delta: number): void {
    const q = rippleRequests;
    for (let r = 0; r < q.count; r += 1) {
      const o = r * 5;
      this.start(q.data[o], q.data[o + 1], q.data[o + 2], q.data[o + 3], q.data[o + 4], 0);
      this.start(q.data[o], q.data[o + 1], q.data[o + 2], q.data[o + 3] * 0.7, q.data[o + 4] * 0.7, -SECOND_RING_DELAY);
    }
    q.count = 0;

    const [hr, hg, hb] = latestScene.params.sky.horizon;
    const light = Math.min(1, 0.06 + (0.2126 * hr + 0.7152 * hg + 0.0722 * hb) * 1.7);
    const s = this.state;
    let count = 0;
    for (let i = 0; i < MAX_RINGS; i += 1) {
      const o = i * 6;
      if (s[o + 5] <= -99) continue;
      s[o + 5] += delta;
      const t = s[o + 5] / SECONDS;
      if (t >= 1) {
        s[o + 5] = -99;
        continue;
      }
      if (t < 0) continue;
      const r = s[o + 3] * (0.08 + 0.92 * Math.sqrt(t));
      this.at.set(s[o], s[o + 1] + 0.004, s[o + 2]);
      this.scale.set(r, r, r);
      this.matrix.compose(this.at, this.flat, this.scale);
      this.rings.setMatrixAt(count, this.matrix);
      this.color.copy(RING_COLOR).multiplyScalar((1 - t) ** 2 * s[o + 4] * light);
      this.rings.setColorAt(count, this.color);
      count += 1;
    }
    this.rings.count = count;
    if (count > 0) {
      this.rings.instanceMatrix.needsUpdate = true;
      if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
    }
  }

  private start(x: number, y: number, z: number, size: number, power: number, age: number): void {
    const o = this.next * 6;
    this.next = (this.next + 1) % MAX_RINGS;
    this.state[o] = x;
    this.state[o + 1] = y;
    this.state[o + 2] = z;
    this.state[o + 3] = size;
    this.state[o + 4] = Math.min(1, power);
    this.state[o + 5] = age;
  }
}
