/**
 * 自然音を空間に置いて鳴らす（Issue #11）。
 *
 * 音を鳴らす点（emitters.ts）ごとに、音源（synth.ts）→ 音量 → PannerNode（HRTF）とつなぐ。
 * 聞き手の位置と向きは、毎フレーム頭に合わせる（SoundscapeSystem）。
 * 比べるために、空間に置かずにステレオで鳴らす経路も並べて持ち、切り替える
 */

import type { Sound, SoundscapeParams } from '../environment/soundscape-params.js';
import { EAR_HEIGHT, GAIN_SMOOTHING, MAX_DISTANCE, MODE_FADE, RECORDINGS, SOUND_TUNING } from './config.js';
import { type Emitter, EMITTERS, emitterCount } from './emitters.js';
import { ImpactVoice } from './impact.js';
import { createSampleSource } from './sample.js';
import type { SoundSource } from './source.js';
import { createProceduralSource } from './synth.js';
import { nextRouting, type RoutingState } from './voice-routing.js';

export type AudioMode = 'spatial' | 'stereo';

/** 原点（利用者の立つ位置）で聞いたときの、距離による音量の下がり方。ステレオの経路にも同じ下がり方を掛ける */
function attenuationAtOrigin(emitter: Emitter): number {
  const [x, y, z] = emitter.position;
  const { refDistance } = SOUND_TUNING[emitter.sound];
  return refDistance / Math.max(refDistance, Math.hypot(x, y - EAR_HEIGHT, z));
}

/** 1つの点の音の経路。鳴っていない間は、HRTF とステレオの経路から外す */
interface Voice extends RoutingState {
  sound: Sound;
  gain: GainNode;
  panner: PannerNode;
  distance: GainNode;
  stereo: StereoPannerNode;
}

export class SoundscapeEngine {
  readonly ctx = new AudioContext();
  private readonly master = this.ctx.createGain();
  private readonly spatialBus = this.ctx.createGain();
  private readonly stereoBus = this.ctx.createGain();
  private readonly voices: Voice[] = [];
  private readonly sources: SoundSource[] = [];
  private readonly meters: [AnalyserNode, AnalyserNode];
  private readonly samples = new Float32Array(1024);
  private modeValue: AudioMode = 'spatial';
  /** 1つの音だけを鳴らすとき、その音。null ならすべて鳴らす（開発中に音を聞き分けるため） */
  private soloSound: Sound | null = null;
  private lastParams: SoundscapeParams | null = null;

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

    EMITTERS.forEach((emitter, i) => this.connectEmitter(emitter, i));
  }

  /**
   * 1つの点の、音源 → 音量 → PannerNode（HRTF）→ 空間の経路を作る。音量が上がるまでは、音量より先はつながない。
   * ステレオの経路は、頭の向きに関係なく、点ごとに左右へ少しずつ散らすだけにする。
   * 距離による音量の下がり方だけは空間の経路とそろえ、聞き比べで差が出るのを向きだけにする
   */
  private connectEmitter(emitter: Emitter, index: number): void {
    const ctx = this.ctx;
    const source = this.createSource(emitter.sound, 1000 + index * 37);
    const gain = new GainNode(ctx, { gain: 0 });
    source.output.connect(gain);

    const panner = new PannerNode(ctx, {
      panningModel: 'HRTF',
      distanceModel: 'inverse',
      refDistance: SOUND_TUNING[emitter.sound].refDistance,
      rolloffFactor: 1,
      maxDistance: MAX_DISTANCE,
      positionX: emitter.position[0],
      positionY: emitter.position[1],
      positionZ: emitter.position[2],
    });
    const distance = new GainNode(ctx, { gain: attenuationAtOrigin(emitter) });
    const stereo = new StereoPannerNode(ctx, { pan: ((index * 0.618) % 1) * 1.2 - 0.6 });
    distance.connect(stereo);

    this.voices.push({ sound: emitter.sound, gain, panner, distance, stereo, connected: false, silentSince: null });
    this.sources.push(source);
  }

  /** 点の音量より先（HRTF とステレオの経路）を、つなぐか外す */
  private route(voice: Voice, connected: boolean): void {
    if (voice.connected === connected) return;
    if (connected) {
      voice.gain.connect(voice.panner).connect(this.spatialBus);
      voice.gain.connect(voice.distance);
      voice.stereo.connect(this.stereoBus);
    } else {
      voice.gain.disconnect();
      voice.panner.disconnect();
      voice.stereo.disconnect();
    }
  }

  /** HRTF の処理につながっている点の数（開発中の確かめ用） */
  get activeVoices(): number {
    return this.voices.filter((v) => v.connected).length;
  }

  /** 録音があれば録音を、なければ手続きで作る仮の音を、音源にする */
  private createSource(sound: Sound, seed: number): SoundSource {
    const procedural = () => createProceduralSource(this.ctx, sound, seed);
    const recording = RECORDINGS[sound];
    if (recording == null) return procedural();
    return createSampleSource(this.ctx, `${import.meta.env.BASE_URL}${recording}`, seed, procedural);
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
    this.lastParams = params;
    const now = this.ctx.currentTime;
    for (const voice of this.voices) {
      const muted = this.soloSound != null && this.soloSound !== voice.sound;
      const target = muted
        ? 0
        : (SOUND_TUNING[voice.sound].mix * params[voice.sound]) / Math.sqrt(emitterCount(voice.sound));
      const next = nextRouting(voice, target, now);
      this.route(voice, next.connected);
      voice.connected = next.connected;
      voice.silentSince = next.silentSince;
      voice.gain.gain.setTargetAtTime(target, now, GAIN_SMOOTHING);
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

  /** 1つの音だけを鳴らす。null ですべてに戻す（開発中に、音ごとの音量を聞き分けるため） */
  solo(sound: Sound | null): void {
    this.soloSound = sound;
    if (this.lastParams) this.setVolumes(this.lastParams);
  }

  /** 空間に置いて鳴らすか、ステレオで鳴らすかを切り替える（#13 で聞き比べる） */
  setMode(mode: AudioMode): void {
    this.modeValue = mode;
    const now = this.ctx.currentTime;
    this.spatialBus.gain.setTargetAtTime(mode === 'spatial' ? 1 : 0, now, MODE_FADE / 3);
    this.stereoBus.gain.setTargetAtTime(mode === 'stereo' ? 1 : 0, now, MODE_FADE / 3);
  }

  /**
   * 手に当たる雨粒のような、操作に応じて鳴らす短い音の経路を作る。
   * 自然音の音量の操作（solo、空間とステレオの切り替え）は受けず、いつも手の位置から空間に鳴らす
   */
  createImpactVoice(seed: number): ImpactVoice {
    return new ImpactVoice(this.ctx, this.master, seed);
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
