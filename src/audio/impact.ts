/**
 * 手に雨粒が当たる「ぽつっ」という短い音を、手の位置から鳴らす。
 *
 * 粒ごとにノードを作らず、手ごとに1つの経路（ノイズ → 帯域のフィルター → 音量 → PannerNode）を持ち、
 * 当たるたびに音量の包絡を打ち直して鳴らす。帯域の中心は粒ごとに変え、同じ音の繰り返しに聞こえないようにする
 */

import { makeRandom } from '../lib/random.js';
import { filter, noise } from './noise.js';

/** 1粒の音が消えるまでの時定数（秒）。短いほど硬い音になる */
const DECAY = 0.018;
/** 帯域の中心の周波数（Hz）の範囲 */
const PITCH = { min: 2200, max: 5200 } as const;

export class ImpactVoice {
  private readonly gain: GainNode;
  private readonly band: BiquadFilterNode;
  private readonly panner: PannerNode;
  private readonly rand: () => number;

  constructor(
    private readonly ctx: AudioContext,
    destination: AudioNode,
    seed: number,
  ) {
    this.rand = makeRandom(seed);
    const source = noise(ctx, 'white', this.rand);
    const high = filter(ctx, 'highpass', 1500);
    this.band = filter(ctx, 'bandpass', 3500, 1.8);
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
    this.band.frequency.setValueAtTime(PITCH.min + (PITCH.max - PITCH.min) * this.rand(), now);
    this.gain.gain.cancelScheduledValues(now);
    this.gain.gain.setValueAtTime(level, now);
    this.gain.gain.setTargetAtTime(0, now + 0.002, DECAY);
  }
}
