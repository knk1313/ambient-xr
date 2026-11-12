/**
 * 録音を繰り返し鳴らす音源（Issue #7）。
 *
 * 録音は60秒のループにしてあり、最後の3秒を最初の3秒に重ねているので、継ぎ目なく繰り返せる。
 * 同じ録音を複数の点で鳴らすので、点ごとに再生を始める位置と速さを少しずつずらし、同じ音に聞こえないようにする
 */

import { makeRandom } from '../lib/random.js';
import type { SoundSource } from './source.js';

/** 再生の速さのずれの幅。±3%（音の高さも同じだけずれるが、気づかない程度） */
const RATE_SPREAD = 0.03;

/** 読み込めた録音の URL。開発用の関数（ambient.audio()）で、録音が鳴っているかを確かめるのに使う */
export const loadedRecordings = new Set<string>();

const buffers = new WeakMap<BaseAudioContext, Map<string, Promise<AudioBuffer>>>();

/** 録音を読み込む。同じ URL は1回だけ読み、点どうしで共有する */
function loadBuffer(ctx: BaseAudioContext, url: string): Promise<AudioBuffer> {
  let byUrl = buffers.get(ctx);
  if (byUrl == null) {
    byUrl = new Map();
    buffers.set(ctx, byUrl);
  }
  let buffer = byUrl.get(url);
  if (buffer == null) {
    buffer = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`${url} を読み込めなかった（${res.status}）`);
        return res.arrayBuffer();
      })
      .then((data) => ctx.decodeAudioData(data))
      .then((decoded) => {
        loadedRecordings.add(url);
        return decoded;
      });
    byUrl.set(url, buffer);
  }
  return buffer;
}

/**
 * 録音を繰り返し鳴らす音源を作る。読み込むまでは鳴らない。
 * 読み込めなかったときは fallback の音源（手続きで作る仮の音）で代わりに鳴らす
 */
export function createSampleSource(
  ctx: BaseAudioContext,
  url: string,
  seed: number,
  fallback: () => SoundSource,
): SoundSource {
  const rand = makeRandom(seed);
  const out = ctx.createGain();
  let node: AudioBufferSourceNode | null = null;
  let substitute: SoundSource | null = null;
  let stopped = false;

  loadBuffer(ctx, url)
    .then((buffer) => {
      if (stopped) return;
      node = new AudioBufferSourceNode(ctx, {
        buffer,
        loop: true,
        playbackRate: 1 + (rand() * 2 - 1) * RATE_SPREAD,
      });
      node.connect(out);
      node.start(0, rand() * buffer.duration);
    })
    .catch((error: unknown) => {
      console.error('[ambient] 録音を読み込めなかったため、仮の音で鳴らす', error);
      if (stopped) return;
      substitute = fallback();
      substitute.output.connect(out);
    });

  return {
    output: out,
    stop() {
      stopped = true;
      node?.stop();
      substitute?.stop();
      out.disconnect();
    },
  };
}
