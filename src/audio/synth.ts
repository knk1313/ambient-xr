/**
 * 録音やモデルの音が届くまで使う、手続きで作る仮の自然音（Issue #11）。
 *
 * 雨・風・波・川はノイズにフィルターと揺らぎを掛けて作る。モデルの音を生成できないときの代わりである
 */

import type { Sound } from '../environment/soundscape-params.js';
import { makeRandom } from '../lib/random.js';
import { filter, noise, wobble } from './noise.js';
import type { SoundSource } from './source.js';

/** 1つの音の作り方。音を out につなぎ、止める必要のある音源は track に渡す。後始末が要るなら返す */
type Generator = (
  ctx: BaseAudioContext,
  out: GainNode,
  rand: () => number,
  track: (node: AudioScheduledSourceNode) => void,
) => (() => void) | void;

const GENERATORS: Record<Sound, Generator> = {
  // 細かい粒の当たる音。高い帯域のノイズに、短い周期の強弱を少し付ける
  rain(ctx, out, rand, track) {
    const source = noise(ctx, 'white', rand);
    track(source);
    source.connect(filter(ctx, 'highpass', 500)).connect(filter(ctx, 'lowpass', 7000)).connect(out);
    track(wobble(ctx, out.gain, 0.8, 0.1, 0.7 + rand() * 0.6, rand));
  },

  // 低いノイズの帯域と強さを、数秒から十数秒の周期で揺らす
  wind(ctx, out, rand, track) {
    const band = filter(ctx, 'bandpass', 450, 0.8);
    const source = noise(ctx, 'brown', rand);
    track(source);
    source.connect(band).connect(out);
    track(wobble(ctx, band.frequency, 450, 250, 0.05 + rand() * 0.05, rand));
    track(wobble(ctx, out.gain, 0.6, 0.4, 0.08 + rand() * 0.06, rand));
  },

  // 寄せては返す波。低めのノイズの強さを、約8秒の周期で大きく揺らす
  waves(ctx, out, rand, track) {
    const source = noise(ctx, 'pink', rand);
    track(source);
    source.connect(filter(ctx, 'lowpass', 900)).connect(out);
    track(wobble(ctx, out.gain, 0.55, 0.45, 0.1 + rand() * 0.04, rand));
  },

  // せせらぎ。2つの帯域のノイズに、速い強弱を重ねる
  stream(ctx, out, rand, track) {
    const mix = ctx.createGain();
    const high = noise(ctx, 'white', rand);
    const low = noise(ctx, 'pink', rand);
    track(high);
    track(low);
    high.connect(filter(ctx, 'bandpass', 2200, 0.6)).connect(mix);
    low.connect(filter(ctx, 'bandpass', 700, 1)).connect(mix);
    mix.connect(out);
    track(wobble(ctx, mix.gain, 0.8, 0.12, 6 + rand() * 3, rand));
    track(wobble(ctx, out.gain, 0.8, 0.1, 2.5 + rand(), rand));
  },

};

/** 音の種類ごとに、仮の音源を1つ作る。seed を点ごとに変えると、点ごとに少し違う音になる */
export function createProceduralSource(ctx: BaseAudioContext, sound: Sound, seed: number): SoundSource {
  const out = ctx.createGain();
  const nodes: AudioScheduledSourceNode[] = [];
  const cleanup = GENERATORS[sound](ctx, out, makeRandom(seed), (node) => nodes.push(node));
  return {
    output: out,
    stop() {
      cleanup?.();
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
