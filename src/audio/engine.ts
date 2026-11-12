/**
 * 自然音を空間に置いて鳴らす（Issue #11）。
 *
 * 音を鳴らす点（emitters.ts）ごとに、音源（synth.ts）→ 音量 → PannerNode（HRTF）とつなぐ。
 * 聞き手の位置と向きは、毎フレーム頭に合わせる（SoundscapeSystem）。
 * 比べるために、空間に置かずにステレオで鳴らす経路も並べて持ち、切り替える
 */

import { SOUNDS, type Sound, type SoundscapeParams } from '../environment/soundscape-params.js';
import { EMITTERS, emitterCount } from './emitters.js';
import { createProceduralSource, type SoundSource } from './synth.js';

export type AudioMode = 'spatial' | 'stereo';

/** 音ごとの基本の音量。自然音のパラメーター（0〜1）にこれを掛ける。全体の釣り合いはここで決める */
const MIX: Record<Sound, number> = {
  rain: 0.9,
  wind: 0.6,
  waves: 0.9,
  stream: 0.6,
  birds: 0.35,
  insects: 0.2,
};
/**
 * 音ごとの、音量が下がり始める距離（m）。波や風のように広い範囲から聞こえる音は大きくし、遠くても小さくなりすぎないようにする。
 * 距離による減り方は inverse（refDistance / 距離）
 */
const REF_DISTANCE: Record<Sound, number> = {
  rain: 3,
  wind: 15,
  waves: 12,
  stream: 8,
  birds: 8,
  insects: 3,
};

/** 原点（利用者の立つ位置）で聞いたときの、距離による音量の下がり方。ステレオの経路にも同じ下がり方を掛ける */
function attenuationAtOrigin(sound: Sound, position: readonly number[]): number {
  const distance = Math.hypot(position[0], position[1] - 1.6, position[2]);
  return REF_DISTANCE[sound] / Math.max(REF_DISTANCE[sound], distance);
}

/** 音量を変えるときの時定数（秒）。小刻みに書き換えても、音がぷつぷつ切れないようにする */
const GAIN_SMOOTHING = 0.15;
/** 空間とステレオを切り替えるときにかける秒数 */
const MODE_FADE = 0.3;

export class SoundscapeEngine {
  readonly ctx = new AudioContext();
  private readonly master = this.ctx.createGain();
  private readonly spatialBus = this.ctx.createGain();
  private readonly stereoBus = this.ctx.createGain();
  private readonly gains = new Map<Sound, GainNode[]>();
  private readonly sources: SoundSource[] = [];
  private readonly meters: [AnalyserNode, AnalyserNode];
  private readonly samples = new Float32Array(1024);
  private modeValue: AudioMode = 'spatial';

  constructor() {
    const ctx = this.ctx;
    this.spatialBus.connect(this.master);
    this.stereoBus.connect(this.master);
    this.stereoBus.gain.value = 0;
    this.master.connect(ctx.destination);

    // 左右の耳の音の大きさを測る（自動の確かめで、音が流れているか、どちらから聞こえるかを見る）
    const splitter = ctx.createChannelSplitter(2);
    this.master.connect(splitter);
    this.meters = [ctx.createAnalyser(), ctx.createAnalyser()];
    splitter.connect(this.meters[0], 0);
    splitter.connect(this.meters[1], 1);

    for (const sound of SOUNDS) this.gains.set(sound, []);
    EMITTERS.forEach((emitter, i) => {
      const source = createProceduralSource(ctx, emitter.sound, 1000 + i * 37);
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.output.connect(gain);

      const panner = new PannerNode(ctx, {
        panningModel: 'HRTF',
        distanceModel: 'inverse',
        refDistance: REF_DISTANCE[emitter.sound],
        rolloffFactor: 1,
        maxDistance: 60,
        positionX: emitter.position[0],
        positionY: emitter.position[1],
        positionZ: emitter.position[2],
      });
      gain.connect(panner).connect(this.spatialBus);

      // ステレオの経路は、頭の向きに関係なく、点ごとに左右へ少しずつ散らすだけにする。
      // 距離による音量の下がり方だけは空間の経路とそろえ、聞き比べで差が出るのを向きだけにする
      const distance = new GainNode(ctx, { gain: attenuationAtOrigin(emitter.sound, emitter.position) });
      const stereo = new StereoPannerNode(ctx, { pan: ((i * 0.618) % 1) * 1.2 - 0.6 });
      gain.connect(distance).connect(stereo).connect(this.stereoBus);

      this.gains.get(emitter.sound)?.push(gain);
      this.sources.push(source);
    });
  }

  get mode(): AudioMode {
    return this.modeValue;
  }

  get running(): boolean {
    return this.ctx.state === 'running';
  }

  /** 音を始める。ブラウザーは利用者の操作の中でないと音を出せないため、クリックや select の中で呼ぶ */
  resume(): void {
    if (this.ctx.state !== 'running') void this.ctx.resume();
  }

  /** 自然音のパラメーターに合わせて、音ごとの音量を変える。同じ音の点は、点の数で割って大きさをそろえる */
  setVolumes(params: SoundscapeParams): void {
    const now = this.ctx.currentTime;
    for (const sound of SOUNDS) {
      const target = (MIX[sound] * params[sound]) / Math.sqrt(emitterCount(sound));
      for (const gain of this.gains.get(sound) ?? []) gain.gain.setTargetAtTime(target, now, GAIN_SMOOTHING);
    }
  }

  /** 聞き手（頭）の位置と、前と上の向きを決める */
  setListener(position: ArrayLike<number>, forward: ArrayLike<number>, up: ArrayLike<number>): void {
    const l = this.ctx.listener;
    l.positionX.value = position[0];
    l.positionY.value = position[1];
    l.positionZ.value = position[2];
    l.forwardX.value = forward[0];
    l.forwardY.value = forward[1];
    l.forwardZ.value = forward[2];
    l.upX.value = up[0];
    l.upY.value = up[1];
    l.upZ.value = up[2];
  }

  /** 空間に置いて鳴らすか、ステレオで鳴らすかを切り替える（#13 で聞き比べる） */
  setMode(mode: AudioMode): void {
    this.modeValue = mode;
    const now = this.ctx.currentTime;
    this.spatialBus.gain.setTargetAtTime(mode === 'spatial' ? 1 : 0, now, MODE_FADE / 3);
    this.stereoBus.gain.setTargetAtTime(mode === 'stereo' ? 1 : 0, now, MODE_FADE / 3);
  }

  /** 左右の耳の音の大きさ（RMS） */
  levels(): { left: number; right: number } {
    const rms = (meter: AnalyserNode) => {
      meter.getFloatTimeDomainData(this.samples);
      let sum = 0;
      for (const v of this.samples) sum += v * v;
      return Math.sqrt(sum / this.samples.length);
    };
    return { left: rms(this.meters[0]), right: rms(this.meters[1]) };
  }

  dispose(): void {
    for (const source of this.sources) source.stop();
    void this.ctx.close();
  }
}
