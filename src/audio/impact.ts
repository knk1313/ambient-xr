/**
 * 手に雨粒が当たる「ぽつっ」という短い音や、手や石が水に入る「ちゃぷっ」という音を、その位置から鳴らす。
 *
 * 粒ごとにノードを作らず、手ごとに1つの経路（ノイズ → 帯域のフィルター → 音量 → PannerNode）を持ち、
 * 当たるたびに音量の包絡を打ち直して鳴らす。帯域の中心は粒ごとに変え、同じ音の繰り返しに聞こえないようにする
 */

import { makeRandom } from '../lib/random.js';
import { filter, noise } from './noise.js';

/**
 * 音の種類。drop は雨粒の「ぽつっ」、splash は手や石が水に入る「ちゃぷっ」。
 * decay は音が消えるまでの時定数（秒、短いほど硬い）、pitch は帯域の中心の周波数（Hz）の範囲
 */
const TONES = {
  drop: { decay: 0.018, pitch: { min: 2200, max: 5200 }, highpass: 1500, q: 1.8 },
  splash: { decay: 0.11, pitch: { min: 450, max: 1500 }, highpass: 180, q: 0.8 },
} as const;
export type ImpactTone = keyof typeof TONES;

export class ImpactVoice {
  private readonly gain: GainNode;
  private readonly band: BiquadFilterNode;
  private readonly panner: PannerNode;
  private readonly rand: () => number;
  private readonly tone: (typeof TONES)[ImpactTone];

  constructor(
    private readonly ctx: AudioContext,
    destination: AudioNode,
    seed: number,
    tone: ImpactTone = 'drop',
  ) {
    this.rand = makeRandom(seed);
    this.tone = TONES[tone];
    const source = noise(ctx, 'white', this.rand);
    const high = filter(ctx, 'highpass', this.tone.highpass);
    this.band = filter(ctx, 'bandpass', (this.tone.pitch.min + this.tone.pitch.max) / 2, this.tone.q);
    this.gain = new GainNode(ctx, { gain: 0 });
    this.panner = new PannerNode(ctx, {
      panningModel: 'HRTF',
      distanceModel: 'inverse',
      refDistance: 0.5,
      rolloffFactor: 1,
    });
    source.connect(high).connect(this.band).connect(this.gain).connect(this.panner).connect(destination);
  }

  /** 音を鳴らす位置（m）を決める。手の位置に合わせて毎フレーム呼ぶ */
  setPosition(x: number, y: number, z: number): void {
    this.panner.positionX.value = x;
    this.panner.positionY.value = y;
    this.panner.positionZ.value = z;
  }

  /** 1粒の音を鳴らす。level は 0〜1 */
  hit(level: number): void {
    const now = this.ctx.currentTime;
    const { pitch, decay } = this.tone;
    this.band.frequency.setValueAtTime(pitch.min + (pitch.max - pitch.min) * this.rand(), now);
    this.gain.gain.cancelScheduledValues(now);
    this.gain.gain.setValueAtTime(level, now);
    this.gain.gain.setTargetAtTime(0, now + 0.002, decay);
  }
}
