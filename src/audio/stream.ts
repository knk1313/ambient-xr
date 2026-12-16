/**
 * nature-audio-gen のモデルで生成した自然音を、少しずつ受け取って鳴らす（Issue #15）。
 *
 * 音を作る場所は2つあり、同じやり取りで受け取る（backend.ts）。
 * - ブラウザーの中の Worker（model/model-worker.ts）。サーバーが要らない
 * - nature-audio-gen の API サーバー（WebSocket）
 *
 * 受け取った音は AudioWorklet（stream-worklet.ts）にため、チャネルを点ごとに分けて渡す。
 * 受け取る本数が点の数より少ないときは、同じ音を点ごとに遅らせて渡し、別の音に聞こえるようにする。
 * AudioWorklet がためている量を返すので、それを見て足りない分だけ頼む。
 * 受け取れないとき、途中で切れたときは、点ごとに手続きで作る仮の音に替える
 */

import type { Sound } from '../environment/soundscape-params.js';
import { DECORRELATE_DELAYS, MODEL_SOUNDS, STREAM } from './config.js';
import type { WorkerRequest, WorkerResponse } from './model/protocol.js';
import ModelWorker from './model/model-worker.ts?worker';
import type { SoundSource } from './source.js';
import type { StreamPlayerOptions } from './stream-worklet.js';
import workletUrl from './stream-worklet.ts?worker&url';

export type StreamState = 'connecting' | 'streaming' | 'failed' | 'closed';

export interface StreamFormat {
  sample_rate: number;
  channels: number;
  chunk_samples: number;
}

/** 音の出どころとのやり取り。受け取ったものは handlers に渡す */
export interface StreamTransport {
  need(chunks: number): void;
  intensity(value: number): void;
  close(): void;
}

export interface TransportHandlers {
  format(format: StreamFormat): void;
  /** elapsed は、その区間の生成にかかった秒数（わかるときだけ） */
  chunk(data: ArrayBuffer, elapsed?: number): void;
  fail(reason: string): void;
}

export interface OpenParams {
  sound: Sound;
  channels: number;
  seed: number;
  intensity: number;
}

export type TransportFactory = (params: OpenParams, handlers: TransportHandlers) => StreamTransport;

/** nature-audio-gen の API サーバーから、WebSocket で受け取る */
export function socketTransport(apiUrl: string): TransportFactory {
  return ({ sound, channels, seed, intensity }, handlers) => {
    const query = new URLSearchParams({
      channels: String(channels),
      seed: String(seed),
      intensity: intensity.toFixed(3),
    });
    const ws = new WebSocket(`${apiUrl.replace(/\/+$/u, '')}/stream/${sound}?${query}`);
    ws.binaryType = 'arraybuffer';
    ws.onmessage = (event) => {
      if (typeof event.data === 'string') {
        const message = JSON.parse(event.data) as StreamFormat & { type: string };
        if (message.type === 'format') handlers.format(message);
      } else if (event.data instanceof ArrayBuffer) {
        handlers.chunk(event.data);
      }
    };
    ws.onerror = () => handlers.fail('つながらなかった');
    ws.onclose = () => handlers.fail('接続が切れた');
    const send = (message: object) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
    };
    return {
      need: (chunks) => send({ type: 'need', chunks }),
      intensity: (value) => send({ type: 'intensity', value }),
      close() {
        ws.onclose = null;
        ws.onerror = null;
        ws.close();
      },
    };
  };
}

const workers: Worker[] = [];
let nextId = 1;
const workerHandlers = new Map<number, TransportHandlers>();

/** n 番目の Worker を返す。最初に使うときに作る */
function modelWorker(n: number): Worker {
  let w = workers[n];
  if (w == null) {
    w = new ModelWorker();
    w.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
      const h = workerHandlers.get(data.id);
      if (h == null) return;
      if (data.type === 'format') h.format(data);
      else if (data.type === 'chunk') h.chunk(data.data, data.elapsed);
      else h.fail(data.message);
    };
    w.onerror = (event) => {
      for (const h of workerHandlers.values()) h.fail(`Worker が止まった：${event.message}`);
    };
    workers[n] = w;
  }
  return w;
}

/**
 * ブラウザーの中の Worker で、モデルを動かして受け取る。
 * 音を STREAM.browser.workers 個の Worker に振り分け、別々の CPU のコアで並べて生成する
 */
export function workerTransport(modelsUrl: string): TransportFactory {
  return ({ sound, channels, seed, intensity }, handlers) => {
    const w = modelWorker(MODEL_SOUNDS.indexOf(sound) % STREAM.browser.workers);
    const id = nextId;
    nextId += 1;
    workerHandlers.set(id, handlers);
    const post = (message: WorkerRequest) => w.postMessage(message);
    post({ type: 'open', id, sound, channels, seed, intensity, modelsUrl, options: STREAM.browser.model });
    return {
      need: (chunks) => post({ type: 'need', id, chunks }),
      intensity: (value) => post({ type: 'intensity', id, value }),
      close() {
        workerHandlers.delete(id);
        post({ type: 'close', id });
      },
    };
  };
}

const worklets = new WeakMap<BaseAudioContext, Promise<void>>();

/** AudioWorklet のモジュールを読み込む。AudioContext ごとに1回だけ */
function loadWorklet(ctx: BaseAudioContext): Promise<void> {
  let loading = worklets.get(ctx);
  if (loading == null) {
    loading = ctx.audioWorklet.addModule(workletUrl);
    worklets.set(ctx, loading);
  }
  return loading;
}

/** 1つの音の、出どころとのやり取りと再生 */
export class ModelStream {
  state: StreamState = 'connecting';
  /** AudioWorklet にたまっている長さ（秒） */
  bufferedSeconds = 0;
  /** 足りなくなって無音になった回数 */
  underruns = 0;
  /** 生成の速さ（実時間の何倍か）。わからないときは null */
  speed: number | null = null;
  private readonly transport: StreamTransport;
  private readonly splitter: ChannelSplitterNode;
  private readonly outputs: AudioNode[] = [];
  private node: AudioWorkletNode | null = null;
  private chunkSeconds = 0;
  /** 頼んだが、まだ届いていない区間の数 */
  private inflight = 0;
  private active = true;
  private sentIntensity: number;
  private readonly failListeners: (() => void)[] = [];
  private readonly timeout: ReturnType<typeof setTimeout>;

  /**
   * points は鳴らす点の数、channels は出どころに頼む独立な音の本数（points 以下）。
   * bufferSeconds だけ先に受け取っておく
   */
  constructor(
    private readonly ctx: AudioContext,
    readonly sound: Sound,
    readonly points: number,
    readonly channels: number,
    seed: number,
    intensity: number,
    factory: TransportFactory,
    private readonly bufferSeconds: number,
    timeoutSeconds: number,
  ) {
    this.splitter = ctx.createChannelSplitter(channels);
    for (let k = 0; k < points; k += 1) {
      const gain = ctx.createGain();
      const delay = k < channels ? 0 : DECORRELATE_DELAYS[(k - channels) % DECORRELATE_DELAYS.length];
      if (delay > 0) {
        const node = new DelayNode(ctx, { delayTime: delay, maxDelayTime: delay });
        this.splitter.connect(node, k % channels);
        node.connect(gain);
      } else {
        this.splitter.connect(gain, k % channels);
      }
      this.outputs.push(gain);
    }
    this.sentIntensity = intensity;
    this.transport = factory(
      { sound, channels, seed, intensity },
      {
        format: (format) => void this.start(format),
        chunk: (data, elapsed) => this.receive(data, elapsed),
        fail: (reason) => this.fail(reason),
      },
    );
    this.timeout = setTimeout(() => {
      if (this.state === 'connecting') this.fail(`${timeoutSeconds}秒で準備ができなかった`);
    }, timeoutSeconds * 1000);
  }

  /** k 番目の点の音を出すノード */
  output(k: number): AudioNode {
    return this.outputs[Math.min(k, this.points - 1)];
  }

  /** 失敗したときに呼ぶ関数を登録する。もう失敗していれば、すぐ呼ぶ */
  onFail(listener: () => void): void {
    if (this.state === 'failed') listener();
    else this.failListeners.push(listener);
  }

  /** 天気の強さ（0〜1）を送る。小さな変化は送らない */
  setIntensity(value: number): void {
    if (Math.abs(value - this.sentIntensity) < STREAM.intensityStep) return;
    this.sentIntensity = value;
    this.transport.intensity(value);
  }

  /** 鳴らしていない間は、次の区間を頼まない（通信と生成の計算を減らす） */
  setActive(active: boolean): void {
    if (this.active === active) return;
    this.active = active;
    this.pump();
  }

  close(): void {
    if (this.state === 'closed') return;
    this.state = 'closed';
    clearTimeout(this.timeout);
    this.transport.close();
    this.node?.disconnect();
    this.splitter.disconnect();
  }

  private receive(data: ArrayBuffer, elapsed?: number): void {
    if (this.state !== 'streaming' || this.node == null) return;
    this.inflight = Math.max(0, this.inflight - 1);
    if (elapsed != null && elapsed > 0) {
      const speed = this.chunkSeconds / elapsed;
      this.speed = this.speed == null ? speed : this.speed * 0.8 + speed * 0.2;
    }
    this.node.port.postMessage(data, [data]);
  }

  private async start(format: StreamFormat): Promise<void> {
    try {
      await loadWorklet(this.ctx);
    } catch (error) {
      this.fail(`AudioWorklet を読み込めなかった（${String(error)}）`);
      return;
    }
    if (this.state !== 'connecting') return;
    clearTimeout(this.timeout);
    const processorOptions: StreamPlayerOptions = {
      channels: format.channels,
      sourceRate: format.sample_rate,
      capacitySeconds: Math.max(STREAM.capacitySeconds, this.bufferSeconds * 2),
      startSeconds: STREAM.startSeconds,
    };
    this.node = new AudioWorkletNode(this.ctx, 'stream-player', {
      numberOfInputs: 0,
      outputChannelCount: [format.channels],
      processorOptions,
    });
    this.node.port.onmessage = (event: MessageEvent<{ bufferedSeconds: number; underruns: number }>) => {
      this.bufferedSeconds = event.data.bufferedSeconds;
      this.underruns = event.data.underruns;
      this.pump();
    };
    this.node.connect(this.splitter);
    this.chunkSeconds = format.chunk_samples / format.sample_rate;
    this.state = 'streaming';
    this.pump();
  }

  /** ためている量と、頼んで届いていない量の合計が足りなければ、足りない分を頼む */
  private pump(): void {
    if (this.state !== 'streaming' || !this.active) return;
    const ahead = this.bufferedSeconds + this.inflight * this.chunkSeconds;
    if (ahead >= this.bufferSeconds) return;
    const chunks = Math.ceil((this.bufferSeconds - ahead) / this.chunkSeconds);
    this.inflight += chunks;
    this.transport.need(chunks);
  }

  private fail(reason: string): void {
    if (this.state === 'closed' || this.state === 'failed') return;
    console.error(`[ambient] ${this.sound} のモデルの音を受け取れないため、仮の音で鳴らす：${reason}`);
    this.close();
    this.state = 'failed';
    for (const listener of this.failListeners.splice(0)) listener();
  }
}

/** モデルの音の k 番目の点を鳴らす音源を作る。受け取れなくなったら fallback の音源に替える */
export function createStreamSource(
  ctx: BaseAudioContext,
  stream: ModelStream,
  k: number,
  fallback: () => SoundSource,
): SoundSource {
  const out = ctx.createGain();
  stream.output(k).connect(out);
  let substitute: SoundSource | null = null;
  let stopped = false;
  stream.onFail(() => {
    if (stopped) return;
    substitute = fallback();
    substitute.output.connect(out);
  });
  return {
    output: out,
    stop() {
      stopped = true;
      substitute?.stop();
      out.disconnect();
    },
  };
}
