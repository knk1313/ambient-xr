import { createSystem } from '@iwsdk/core';
import { soundscape } from '../runtime/audio.js';
import { environment } from '../runtime/environment.js';

/** 音量を計算し直す間隔（秒）。音量は4秒かけて変わるので、毎フレームは要らない */
const VOLUME_REFRESH_SECONDS = 0.1;

/**
 * 自然音を、頭の位置と向きに合わせて空間に鳴らす（Issue #11）。
 *
 * 音量は環境のコントローラーの soundscapeParams() から取る。天気や場所の切り替えの補間はそこで済んでいる。
 * ブラウザーは利用者の操作がないと音を出せないため、最初のクリック、キー、XR の select で音を始める
 */
export class SoundscapeSystem extends createSystem({}) {
  private readonly engine = soundscape();
  private readonly position = new Float32Array(3);
  private readonly forward = new Float32Array(3);
  private readonly up = new Float32Array(3);
  private sinceVolume = Number.POSITIVE_INFINITY;
  private session: XRSession | null = null;
  private readonly resume = () => this.engine.resume();

  init(): void {
    window.addEventListener('pointerdown', this.resume);
    window.addEventListener('keydown', this.resume);
    this.cleanupFuncs.push(
      () => window.removeEventListener('pointerdown', this.resume),
      () => window.removeEventListener('keydown', this.resume),
      () => this.session?.removeEventListener('selectstart', this.resume),
    );
  }

  update(delta: number): void {
    const session = this.world.session ?? null;
    if (session !== this.session) {
      this.session?.removeEventListener('selectstart', this.resume);
      session?.addEventListener('selectstart', this.resume);
      this.session = session;
    }

    // 頭の行列の列は、X（右）、Y（上）、Z（後ろ）の向き。前は -Z
    const head = this.player.head;
    head.updateWorldMatrix(true, false);
    const e = head.matrixWorld.elements;
    this.position[0] = e[12];
    this.position[1] = e[13];
    this.position[2] = e[14];
    this.forward[0] = -e[8];
    this.forward[1] = -e[9];
    this.forward[2] = -e[10];
    this.up[0] = e[4];
    this.up[1] = e[5];
    this.up[2] = e[6];
    this.engine.setListener(this.position, this.forward, this.up);

    this.sinceVolume += delta;
    if (this.sinceVolume < VOLUME_REFRESH_SECONDS) return;
    this.sinceVolume = 0;
    this.engine.setVolumes(environment.soundscapeParams());
  }
}
