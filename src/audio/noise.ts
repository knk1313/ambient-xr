/**
 * 手続きで音を作るための道具（Issue #11）。ノイズ、フィルター、ゆっくりした揺らぎ
 */

import { makeRandom } from '../lib/random.js';

export type NoiseColor = 'white' | 'pink' | 'brown';
const NOISE_SECONDS = 8;
const noiseCache = new WeakMap<BaseAudioContext, Map<NoiseColor, AudioBuffer>>();

/** ノイズの音を8秒分作る。色ごとに1つだけ作り、音源どうしで共有する */
function noiseBuffer(ctx: BaseAudioContext, color: NoiseColor): AudioBuffer {
  let byColor = noiseCache.get(ctx);
  if (byColor == null) {
    byColor = new Map();
    noiseCache.set(ctx, byColor);
  }
  const cached = byColor.get(color);
  if (cached) return cached;
  const length = Math.floor(ctx.sampleRate * NOISE_SECONDS);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const rand = makeRandom(color.length * 7919);
  let b0 = 0, b1 = 0, b2 = 0, last = 0;
  for (let i = 0; i < length; i += 1) {
    const white = rand() * 2 - 1;
    if (color === 'white') data[i] = white * 0.5;
    else if (color === 'pink') {
      // Paul Kellet の簡易なピンクノイズ
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.12;
    } else {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
  }
  byColor.set(color, buffer);
  return buffer;
}

/** ノイズを、ずらした位置から繰り返し鳴らす。点ごとにずらすと、隣の点と同じ音にならない */
export function noise(ctx: BaseAudioContext, color: NoiseColor, rand: () => number): AudioBufferSourceNode {
  const node = ctx.createBufferSource();
  node.buffer = noiseBuffer(ctx, color);
  node.loop = true;
  node.start(0, rand() * NOISE_SECONDS);
  return node;
}

export function filter(ctx: BaseAudioContext, type: BiquadFilterType, frequency: number, q = 0.7): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = q;
  return f;
}

/** param を、中心の値 center から ± depth だけ、rate（Hz）でゆっくり揺らす */
export function wobble(ctx: BaseAudioContext, param: AudioParam, center: number, depth: number, rate: number, rand: () => number): OscillatorNode {
  param.value = center;
  const osc = ctx.createOscillator();
  osc.frequency.value = rate;
  const amount = ctx.createGain();
  amount.gain.value = depth;
  osc.connect(amount).connect(param);
  osc.start(ctx.currentTime + rand() / rate);
  return osc;
}
