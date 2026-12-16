/**
 * ブラウザーの中で、nature-audio-gen のモデル（ONNX）から自然音を生成する Worker。
 *
 * 描画や音の処理と別のスレッドで動かし、生成に時間がかかってもフレームレートを落とさない。
 * やり取りは nature-audio-gen の API サーバー（WebSocket）と同じ形にし、接続の代わりに id で分ける。
 * 生成は1区間ずつ、頼まれた順に行う。音ごとに順番に回るので、1つの音だけが先に進むことはない
 */

import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { makeRandom } from '../../lib/random.js';
import { type Decode, LatentStream, type LatentStreamOptions, type ModelShape } from './latent-stream.js';
import { makeGaussian } from './noise-synth.js';
import type { WorkerRequest, WorkerResponse } from './protocol.js';

interface CategoryEntry {
  file: string;
  sample_rate: number;
  hop_length: number;
  latent_dim: number;
  noise_bands: number;
  gain: number;
}

ort.env.wasm.wasmPaths = { wasm: new URL(wasmUrl, self.location.href).href };
// 複数のスレッドには、ページが cross-origin isolated である必要がある。GitHub Pages では設定できないため1つにする
ort.env.wasm.numThreads = 1;

const scope = self as unknown as {
  postMessage(message: WorkerResponse, transfer?: Transferable[]): void;
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
};

let manifest: Promise<{ base: string; categories: Record<string, CategoryEntry> }> | null = null;
const sessions = new Map<string, Promise<ort.InferenceSession>>();
const streams = new Map<number, LatentStream>();
const queue: number[] = [];
let running = false;

function loadManifest(modelsUrl: string) {
  manifest ??= fetch(`${modelsUrl}models.json`).then(async (res) => {
    if (!res.ok) throw new Error(`models.json を読み込めなかった（${res.status}）`);
    const json = (await res.json()) as { categories: Record<string, CategoryEntry> };
    return { base: modelsUrl, categories: json.categories };
  });
  return manifest;
}

function loadSession(url: string): Promise<ort.InferenceSession> {
  let session = sessions.get(url);
  if (session == null) {
    session = ort.InferenceSession.create(url, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
    sessions.set(url, session);
  }
  return session;
}

function decoder(session: ort.InferenceSession, shape: ModelShape): Decode {
  return async (z, channels, frames) => {
    // z は窓を進めるたびに書き換えるので、写してから渡す
    const input = new ort.Tensor('float32', z.slice(), [channels, shape.latentDim, frames]);
    const out = await session.run({ z: input });
    return { wave: out.wave.data as Float32Array, amplitude: out.amplitude.data as Float32Array };
  };
}

async function open(request: Extract<WorkerRequest, { type: 'open' }>): Promise<void> {
  const { id, sound, channels, seed, intensity, modelsUrl, options } = request;
  try {
    const { base, categories } = await loadManifest(modelsUrl);
    const entry = categories[sound];
    if (entry == null) throw new Error(`${sound} のモデルがない`);
    const session = await loadSession(`${base}${entry.file}`);
    const shape: ModelShape = {
      sampleRate: entry.sample_rate,
      hop: entry.hop_length,
      latentDim: entry.latent_dim,
      noiseBands: entry.noise_bands,
      gain: entry.gain,
    };
    const stream = new LatentStream(
      decoder(session, shape),
      shape,
      channels,
      options as LatentStreamOptions,
      makeGaussian(makeRandom(seed)),
      intensity,
    );
    streams.set(id, stream);
    scope.postMessage({ type: 'format', id, sample_rate: shape.sampleRate, channels, chunk_samples: stream.chunkSamples });
  } catch (error) {
    scope.postMessage({ type: 'error', id, message: String(error) });
  }
}

/** 頼まれた区間を、1つずつ順に生成して送る */
async function drain(): Promise<void> {
  if (running) return;
  running = true;
  while (queue.length > 0) {
    const id = queue.shift() as number;
    const stream = streams.get(id);
    if (stream == null) continue;
    const started = performance.now();
    try {
      const chunk = await stream.next();
      const elapsed = (performance.now() - started) / 1000;
      if (!streams.has(id)) continue;
      scope.postMessage({ type: 'chunk', id, data: chunk.buffer as ArrayBuffer, elapsed }, [chunk.buffer]);
    } catch (error) {
      streams.delete(id);
      scope.postMessage({ type: 'error', id, message: String(error) });
    }
  }
  running = false;
}

scope.onmessage = ({ data }) => {
  switch (data.type) {
    case 'open':
      void open(data);
      break;
    case 'need':
      for (let i = 0; i < data.chunks; i += 1) queue.push(data.id);
      void drain();
      break;
    case 'intensity':
      streams.get(data.id)?.setIntensity(data.value);
      break;
    case 'close':
      streams.delete(data.id);
      break;
  }
};
