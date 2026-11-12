/**
 * 録音やモデルの音が届くまで使う、手続きで作る仮の自然音（Issue #11）。
 *
 * 雨・風・波・川はノイズにフィルターと揺らぎを掛けて作る。虫は高い音をパルスで鳴らし、鳥は短いさえずりを
 * ランダムな間隔で鳴らす。どれも #7 の録音、#15 の API の音に差し替える前提の、つなぎである
 */

import type { Sound } from '../environment/soundscape-params.js';
import { makeRandom } from '../lib/random.js';

/** 音の出どころ。空間に置く部分（engine.ts）は output だけを使う。録音や API の音も同じ形にする */
export interface SoundSource {
  readonly output: AudioNode;
  stop(): void;
}

type NoiseColor = 'white' | 'pink' | 'brown';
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
function noise(ctx: BaseAudioContext, color: NoiseColor, rand: () => number): AudioBufferSourceNode {
  const node = ctx.createBufferSource();
  node.buffer = noiseBuffer(ctx, color);
  node.loop = true;
  node.start(0, rand() * NOISE_SECONDS);
  return node;
}

function filter(ctx: BaseAudioContext, type: BiquadFilterType, frequency: number, q = 0.7): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = q;
  return f;
}

/** param を、中心の値 center から ± depth だけ、rate（Hz）でゆっくり揺らす */
function wobble(ctx: BaseAudioContext, param: AudioParam, center: number, depth: number, rate: number, rand: () => number): OscillatorNode {
  param.value = center;
  const osc = ctx.createOscillator();
  osc.frequency.value = rate;
  const amount = ctx.createGain();
  amount.gain.value = depth;
  osc.connect(amount).connect(param);
  osc.start(ctx.currentTime + rand() / rate);
  return osc;
}

/** 鳥のさえずりを、ランダムな間隔で鳴らし続ける。止めるまで次のさえずりを予約する */
function birds(ctx: BaseAudioContext, out: GainNode, rand: () => number): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const chirp = () => {
    const t0 = ctx.currentTime + 0.02;
    const notes = 2 + Math.floor(rand() * 4);
    const base = 2600 + rand() * 1800;
    for (let n = 0; n < notes; n += 1) {
      const t = t0 + n * (0.09 + rand() * 0.06);
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * (0.9 + rand() * 0.3), t);
      osc.frequency.exponentialRampToValueAtTime(base * (1.2 + rand() * 0.4), t + 0.07);
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(0.5, t + 0.01);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(env).connect(out);
      osc.start(t);
      osc.stop(t + 0.1);
    }
    timer = setTimeout(chirp, 1200 + rand() * 4000);
  };
  timer = setTimeout(chirp, rand() * 3000);
  return () => {
    if (timer != null) clearTimeout(timer);
  };
}

/** 音の種類ごとに、仮の音源を1つ作る。seed を点ごとに変えると、点ごとに少し違う音になる */
export function createProceduralSource(ctx: BaseAudioContext, sound: Sound, seed: number): SoundSource {
  const rand = makeRandom(seed);
  const out = ctx.createGain();
  const nodes: AudioScheduledSourceNode[] = [];
  let stopExtra: (() => void) | null = null;
  const add = <T extends AudioScheduledSourceNode>(node: T): T => {
    nodes.push(node);
    return node;
  };

  switch (sound) {
    case 'rain': {
      // 細かい粒の当たる音。高い帯域のノイズに、短い周期の強弱を少し付ける
      add(noise(ctx, 'white', rand)).connect(filter(ctx, 'highpass', 500)).connect(filter(ctx, 'lowpass', 7000)).connect(out);
      add(wobble(ctx, out.gain, 0.8, 0.1, 0.7 + rand() * 0.6, rand));
      break;
    }
    case 'wind': {
      // 低いノイズの帯域と強さを、数秒から十数秒の周期で揺らす
      const band = filter(ctx, 'bandpass', 450, 0.8);
      add(noise(ctx, 'brown', rand)).connect(band).connect(out);
      add(wobble(ctx, band.frequency, 450, 250, 0.05 + rand() * 0.05, rand));
      add(wobble(ctx, out.gain, 0.6, 0.4, 0.08 + rand() * 0.06, rand));
      break;
    }
    case 'waves': {
      // 寄せては返す波。低めのノイズの強さを、約8秒の周期で大きく揺らす
      add(noise(ctx, 'pink', rand)).connect(filter(ctx, 'lowpass', 900)).connect(out);
      add(wobble(ctx, out.gain, 0.55, 0.45, 0.1 + rand() * 0.04, rand));
      break;
    }
    case 'stream': {
      // せせらぎ。2つの帯域のノイズに、速い強弱を重ねる
      const mix = ctx.createGain();
      add(noise(ctx, 'white', rand)).connect(filter(ctx, 'bandpass', 2200, 0.6)).connect(mix);
      add(noise(ctx, 'pink', rand)).connect(filter(ctx, 'bandpass', 700, 1)).connect(mix);
      mix.connect(out);
      add(wobble(ctx, mix.gain, 0.8, 0.12, 6 + rand() * 3, rand));
      add(wobble(ctx, out.gain, 0.8, 0.1, 2.5 + rand(), rand));
      break;
    }
    case 'insects': {
      // コオロギのような声。高い音を速いパルスで刻み、さらに遅い周期で鳴いては休む
      const carrier = add(ctx.createOscillator());
      carrier.frequency.value = 4300 + rand() * 600;
      carrier.start();
      const pulse = ctx.createGain();
      const gate = ctx.createGain();
      carrier.connect(pulse).connect(gate).connect(out);
      add(wobble(ctx, pulse.gain, 0.5, 0.5, 28 + rand() * 8, rand));
      add(wobble(ctx, gate.gain, 0.5, 0.5, 0.8 + rand() * 0.6, rand));
      out.gain.value = 0.3;
      break;
    }
    case 'birds': {
      stopExtra = birds(ctx, out, rand);
      break;
    }
  }

  return {
    output: out,
    stop() {
      stopExtra?.();
      for (const node of nodes) {
        try {
          node.stop();
        } catch {
          // 始まっていない音源は止められないが、止める必要もない
        }
      }
      out.disconnect();
    },
  };
}
