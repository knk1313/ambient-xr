import { createSystem } from '@iwsdk/core';
import { soundscape } from '../runtime/audio.js';
import { breath } from '../runtime/breath.js';
import { environment } from '../runtime/environment.js';
import { readHeadPose } from './head.js';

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
      // XR に入ったときにも音を始める。インストールしたアプリ（TWA）はクリックなしで XR に入るため、
      // ここで始めないと、最初にトリガーを押すまで無音になる。アプリ一覧のアイコンを押したことが利用者の操作になる
      if (session != null) this.engine.resume();
    }

    readHeadPose(this.player.head, this.position, this.forward, this.up);
    this.engine.setListener(this.position, this.forward, this.up);

    this.sinceVolume += delta;
    if (this.sinceVolume < VOLUME_REFRESH_SECONDS) return;
    this.sinceVolume = 0;
    const params = environment.soundscapeParams();
    // 呼吸に合わせて両手を上げると、風と波の音も強まる（BreathSystem）
    if (breath.gust > 0.01) {
      params.wind = Math.min(1, params.wind + breath.gust * 0.5);
      if (params.waves > 0) params.waves = Math.min(1, params.waves + breath.gust * 0.3);
    }
    this.engine.setVolumes(params);
  }
}
