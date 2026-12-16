/**
 * 自然音を空間に置いて鳴らす（Issue #11）。
 *
 * 音を鳴らす点（emitters.ts）ごとに、音源 → 音量 → PannerNode（HRTF）とつなぐ。
 * 音源は、モデルで生成した音（stream.ts）、録音（sample.ts）、手続きで作る仮の音（synth.ts）のどれかで、
 * モデルの音と仮の音（local）は、操作で切り替えられる。
 * 聞き手の位置と向きは、毎フレーム頭に合わせる（SoundscapeSystem）。
 * 比べるために、空間に置かずにステレオで鳴らす経路も並べて持ち、切り替える
 */

import type { Sound, SoundscapeParams } from '../environment/soundscape-params.js';
import { type AudioBackend, resolveAudioBackend } from './backend.js';
import {
  EAR_HEIGHT,
  GAIN_SMOOTHING,
  MAX_DISTANCE,
  MODE_FADE,
  MODEL_SOUNDS,
  RECORDINGS,
  SOUND_TUNING,
  STREAM,
} from './config.js';
import { type Emitter, EMITTERS, emitterCount } from './emitters.js';
import { type ImpactTone, ImpactVoice } from './impact.js';
import { createSampleSource } from './sample.js';
import type { SoundSource } from './source.js';
import {
  createStreamSource,
  ModelStream,
  socketTransport,
  type StreamState,
  type TransportFactory,
  workerTransport,
} from './stream.js';
import { createProceduralSource } from './synth.js';
import { nextRouting, type RoutingState } from './voice-routing.js';

export type AudioMode = 'spatial' | 'stereo';

/** 雨・風・波・川の音の出どころ。model はモデルで生成した音、local は手続きで作る仮の音 */
export type SourceKind = 'model' | 'local';

/** モデルの音の、音ごとの状態（開発中の確かめ用） */
export interface StreamStatus {
  state: StreamState;
  bufferedSeconds: number;
  underruns: number;
  /** 生成の速さ（実時間の何倍か）。1 を下回ると途切れる */
  speed: number | null;
}

/** 原点（利用者の立つ位置）で聞いたときの、距離による音量の下がり方。ステレオの経路にも同じ下がり方を掛ける */
function attenuationAtOrigin(emitter: Emitter): number {
  const [x, y, z] = emitter.position;
  const { refDistance } = SOUND_TUNING[emitter.sound];
  return refDistance / Math.max(refDistance, Math.hypot(x, y - EAR_HEIGHT, z));
}

/** 1つの点の音の経路。鳴っていない間は、HRTF とステレオの経路から外す */
interface Voice extends RoutingState {
  sound: Sound;
  /** 同じ音の点の中での番号。API の音のチャネルの番号に使う */
  index: number;
  seed: number;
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
  /** モデルの音を生成する場所。null ならモデルを使わない */
  readonly backend: AudioBackend | null = resolveAudioBackend(location.search, import.meta.env.VITE_NATURE_AUDIO_URL);
  private sourceKindValue: SourceKind = this.backend != null ? 'model' : 'local';
  private readonly streams = new Map<Sound, ModelStream>();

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

    const counts = new Map<Sound, number>();
    EMITTERS.forEach((emitter, i) => {
      const index = counts.get(emitter.sound) ?? 0;
      counts.set(emitter.sound, index + 1);
      this.connectEmitter(emitter, i, index);
    });
  }

  /**
   * 1つの点の、音源 → 音量 → PannerNode（HRTF）→ 空間の経路を作る。音量が上がるまでは、音量より先はつながない。
   * ステレオの経路は、頭の向きに関係なく、点ごとに左右へ少しずつ散らすだけにする。
   * 距離による音量の下がり方だけは空間の経路とそろえ、聞き比べで差が出るのを向きだけにする
   */
  private connectEmitter(emitter: Emitter, index: number, indexInSound: number): void {
    const ctx = this.ctx;
    const seed = 1000 + index * 37;
    const source = this.createSource(emitter.sound, seed, indexInSound);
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

    this.voices.push({ sound: emitter.sound, index: indexInSound, seed, gain, panner, distance, stereo, connected: false, silentSince: null });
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

  /** API の音（選ばれているとき）、録音、手続きで作る仮の音の順に、使えるものを音源にする */
  private createSource(sound: Sound, seed: number, index: number): SoundSource {
    const procedural = () => createProceduralSource(this.ctx, sound, seed);
    if (this.sourceKindValue === 'model' && this.backend != null && MODEL_SOUNDS.includes(sound)) {
      return createStreamSource(this.ctx, this.stream(sound, this.backend), index, procedural);
    }
    const recording = RECORDINGS[sound];
    if (recording == null) return procedural();
    return createSampleSource(this.ctx, `${import.meta.env.BASE_URL}${recording}`, seed, procedural);
  }

  /**
   * 音のモデルの音を返す。1つの音につき1つだけ作る。
   * API サーバーからは点の数だけ独立な音を受け取り、ブラウザーの中では計算を減らすため本数を絞る
   */
  private stream(sound: Sound, backend: AudioBackend): ModelStream {
    let stream = this.streams.get(sound);
    if (stream == null) {
      const seed = Math.floor(Math.random() * 2 ** 31);
      const points = emitterCount(sound);
      const intensity = this.lastParams?.[sound] ?? 0.5;
      let factory: TransportFactory;
      let channels: number;
      let settings: { bufferSeconds: number; timeoutSeconds: number };
      if (backend.kind === 'api') {
        factory = socketTransport(backend.url);
        channels = points;
        settings = STREAM.api;
      } else {
        factory = workerTransport(new URL(`${import.meta.env.BASE_URL}models/`, location.href).href);
        channels = Math.min(points, STREAM.browser.channels);
        settings = STREAM.browser;
      }
      stream = new ModelStream(
        this.ctx,
        sound,
        points,
        channels,
        seed,
        intensity,
        factory,
        settings.bufferSeconds,
        settings.timeoutSeconds,
      );
      this.streams.set(sound, stream);
    }
    return stream;
  }

  get sourceKind(): SourceKind {
    return this.sourceKindValue;
  }

  /** モデルの音の、音ごとの状態 */
  streamStatus(): Partial<Record<Sound, StreamStatus>> {
    const status: Partial<Record<Sound, StreamStatus>> = {};
    for (const [sound, s] of this.streams) {
      status[sound] = { state: s.state, bufferedSeconds: s.bufferedSeconds, underruns: s.underruns, speed: s.speed };
    }
    return status;
  }

  /**
   * 雨・風・波・川を、モデルの音（model）と手続きで作る仮の音（local）で切り替える。
   * 音量の先の経路はそのままにし、音源だけを差し替える。音量は GAIN_SMOOTHING でなめらかに変わる
   */
  setSourceKind(kind: SourceKind): void {
    if (kind === 'model' && this.backend == null) {
      console.warn('[ambient] audio-model=off なので、モデルの音には切り替えられない');
      return;
    }
    if (kind === this.sourceKindValue) return;
    this.sourceKindValue = kind;
    for (const stream of this.streams.values()) stream.close();
    this.streams.clear();
    this.voices.forEach((voice, i) => {
      if (!MODEL_SOUNDS.includes(voice.sound)) return;
      this.sources[i].stop();
      this.sources[i] = this.createSource(voice.sound, voice.seed, voice.index);
      this.sources[i].output.connect(voice.gain);
    });
    if (this.lastParams) this.setVolumes(this.lastParams);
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
    // モデルには天気の強さを送り、どの点でも鳴らしていない音は、次の区間を頼まない
    for (const [sound, stream] of this.streams) {
      stream.setIntensity(params[sound]);
      stream.setActive(this.voices.some((v) => v.sound === sound && v.connected));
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
  createImpactVoice(seed: number, tone: ImpactTone = 'drop'): ImpactVoice {
    return new ImpactVoice(this.ctx, this.master, seed, tone);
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
    for (const stream of this.streams.values()) stream.close();
    void this.ctx.close();
  }
}
