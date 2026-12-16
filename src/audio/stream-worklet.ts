/**
 * API から受け取った音を鳴らす AudioWorklet（Issue #15）。
 *
 * 音の処理のスレッドで動くので、描画などメインのスレッドが重くなっても音が途切れない。
 * メインのスレッド（stream.ts）から区間の音を受け取ってため、出力の周波数に変えて鳴らす。
 * ためている量を定期的に返し、メインのスレッドはそれを見て API に次の区間を頼む
 */

import { StreamBuffer } from './stream-buffer.js';

// AudioWorklet の中にだけある名前。TypeScript の DOM の型には含まれない
declare const sampleRate: number;
declare const currentTime: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(
  name: string,
  processor: new (options: { processorOptions: StreamPlayerOptions }) => AudioWorkletProcessor,
): void;

export interface StreamPlayerOptions {
  channels: number;
  /** 受け取る音の標本化周波数 */
  sourceRate: number;
  /** ためられる長さ（秒） */
  capacitySeconds: number;
  /** 鳴らし始める（足りなくなった後に再び鳴らす）までにためる長さ（秒） */
  startSeconds: number;
}

/** ためている量を返す間隔（秒） */
const REPORT_SECONDS = 0.05;

class StreamPlayer extends AudioWorkletProcessor {
  private readonly buffer: StreamBuffer;
  private readonly step: number;
  private readonly sourceRate: number;
  private lastReport = -Infinity;

  constructor({ processorOptions: o }: { processorOptions: StreamPlayerOptions }) {
    super();
    this.sourceRate = o.sourceRate;
    this.step = o.sourceRate / sampleRate;
    this.buffer = new StreamBuffer(
      o.channels,
      Math.ceil(o.capacitySeconds * o.sourceRate),
      Math.ceil(o.startSeconds * o.sourceRate),
    );
    this.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
      this.buffer.push(new Float32Array(event.data));
      this.report();
    };
  }

  private report(): void {
    this.lastReport = currentTime;
    this.port.postMessage({
      bufferedSeconds: this.buffer.available / this.sourceRate,
      underruns: this.buffer.underruns,
    });
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const out = outputs[0];
    if (out.length > 0) this.buffer.read(out, out[0].length, this.step);
    if (currentTime - this.lastReport >= REPORT_SECONDS) this.report();
    return true;
  }
}

registerProcessor('stream-player', StreamPlayer);
