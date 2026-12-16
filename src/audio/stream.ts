/**
 * nature-audio-gen の API から、モデルで生成した自然音を WebSocket で受け取って鳴らす（Issue #15）。
 *
 * 1つの音（雨、風など）につき接続を1本だけ張り、その音を鳴らす点の数だけ独立な音を受け取る。
 * 受け取った音は AudioWorklet（stream-worklet.ts）にため、チャネルを点ごとに分けて渡す。
 * AudioWorklet がためている量を返すので、それを見て足りない分だけ API に頼む。
 * つながらないとき、途中で切れたときは、点ごとに手続きで作る仮の音に替える
 */

import type { Sound } from '../environment/soundscape-params.js';
import { STREAM } from './config.js';
import type { SoundSource } from './source.js';
import type { StreamPlayerOptions } from './stream-worklet.js';
import workletUrl from './stream-worklet.ts?worker&url';

export type StreamState = 'connecting' | 'streaming' | 'failed' | 'closed';

interface FormatMessage {
  type: 'format';
  sample_rate: number;
  channels: number;
  chunk_samples: number;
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

/** 1つの音の、API との接続と再生 */
export class ModelStream {
  state: StreamState = 'connecting';
  /** AudioWorklet にたまっている長さ（秒） */
  bufferedSeconds = 0;
  /** 足りなくなって無音になった回数 */
  underruns = 0;
  private readonly ws: WebSocket;
  private readonly splitter: ChannelSplitterNode;
  private node: AudioWorkletNode | null = null;
  private chunkSeconds = 0;
  /** 頼んだが、まだ届いていない区間の数 */
  private inflight = 0;
  private active = true;
  private sentIntensity: number;
  private readonly failListeners: (() => void)[] = [];
  private readonly timeout: ReturnType<typeof setTimeout>;

  constructor(
    private readonly ctx: AudioContext,
    apiUrl: string,
    readonly sound: Sound,
    readonly channels: number,
    seed: number,
    intensity: number,
  ) {
    this.splitter = ctx.createChannelSplitter(channels);
    this.sentIntensity = intensity;
    const query = new URLSearchParams({
      channels: String(channels),
      seed: String(seed),
      intensity: intensity.toFixed(3),
    });
    this.ws = new WebSocket(`${apiUrl.replace(/\/+$/u, '')}/stream/${sound}?${query}`);
    this.ws.binaryType = 'arraybuffer';
    this.ws.onmessage = (event) => this.receive(event.data);
    this.ws.onerror = () => this.fail('つながらなかった');
    this.ws.onclose = () => this.fail('接続が切れた');
    this.timeout = setTimeout(() => {
      if (this.state === 'connecting') this.fail(`${STREAM.connectTimeoutSeconds}秒で応答がなかった`);
    }, STREAM.connectTimeoutSeconds * 1000);
  }

  /** k 番目の点の音を出すノードと、その出力の番号 */
  channel(k: number): { node: AudioNode; output: number } {
    return { node: this.splitter, output: Math.min(k, this.channels - 1) };
  }

  /** 失敗したときに呼ぶ関数を登録する。もう失敗していれば、すぐ呼ぶ */
  onFail(listener: () => void): void {
    if (this.state === 'failed') listener();
    else this.failListeners.push(listener);
  }

  /** 天気の強さ（0〜1）を API に送る。小さな変化は送らない */
  setIntensity(value: number): void {
    if (Math.abs(value - this.sentIntensity) < STREAM.intensityStep) return;
    this.sentIntensity = value;
    if (this.state === 'streaming') this.ws.send(JSON.stringify({ type: 'intensity', value }));
  }

  /** 鳴らしていない間は、次の区間を頼まない（通信と API の計算を減らす） */
  setActive(active: boolean): void {
    if (this.active === active) return;
    this.active = active;
    this.pump();
  }

  close(): void {
    if (this.state === 'closed') return;
    this.state = 'closed';
    clearTimeout(this.timeout);
    this.ws.onclose = null;
    this.ws.onerror = null;
    this.ws.close();
    this.node?.disconnect();
    this.splitter.disconnect();
  }

  private receive(data: unknown): void {
    if (this.state === 'closed' || this.state === 'failed') return;
    if (typeof data === 'string') {
      const message = JSON.parse(data) as FormatMessage;
      if (message.type === 'format') void this.start(message);
      return;
    }
    if (data instanceof ArrayBuffer && this.node != null) {
      this.inflight = Math.max(0, this.inflight - 1);
      this.node.port.postMessage(data, [data]);
    }
  }

  private async start(format: FormatMessage): Promise<void> {
    try {
      await loadWorklet(this.ctx);
    } catch (error) {
      this.fail('AudioWorklet を読み込めなかった', error);
      return;
    }
    if (this.state !== 'connecting') return;
    clearTimeout(this.timeout);
    const processorOptions: StreamPlayerOptions = {
      channels: format.channels,
      sourceRate: format.sample_rate,
      capacitySeconds: STREAM.capacitySeconds,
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
    if (ahead >= STREAM.bufferSeconds) return;
    const chunks = Math.ceil((STREAM.bufferSeconds - ahead) / this.chunkSeconds);
    this.inflight += chunks;
    this.ws.send(JSON.stringify({ type: 'need', chunks }));
  }

  private fail(reason: string, error?: unknown): void {
    if (this.state === 'closed' || this.state === 'failed') return;
    console.error(`[ambient] ${this.sound} の音を API から受け取れないため、仮の音で鳴らす：${reason}`, error ?? '');
    this.close();
    this.state = 'failed';
    for (const listener of this.failListeners.splice(0)) listener();
  }
}

/**
 * API の音の k 番目のチャネルを鳴らす音源を作る。API から受け取れなくなったら fallback の音源に替える
 */
export function createStreamSource(
  ctx: BaseAudioContext,
  stream: ModelStream,
  k: number,
  fallback: () => SoundSource,
): SoundSource {
  const out = ctx.createGain();
  const { node, output } = stream.channel(k);
  node.connect(out, output);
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
