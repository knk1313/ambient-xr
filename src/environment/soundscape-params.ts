/**
 * 環境から、自然音の音量のパラメーターを作る（Issue #6）。#11 の音源と、M3 で呼ぶ API がこれを使う。
 *
 * 音は雨・風・波・川の4つで、どれも nature-audio-gen のモデルで生成する。
 * 鳥と虫の声は、作品の音を自然音のテクスチャに絞るため鳴らさない。
 */

import { SOUND } from './config.js';
import { clamp01 } from '../lib/math.js';
import { windFor } from './scene-params.js';
import { type EnvironmentState, normalizeState } from './state.js';

export const SOUNDS = ['rain', 'wind', 'waves', 'stream'] as const;
export type Sound = (typeof SOUNDS)[number];

/** 音ごとの音量（0〜1）。0 の音は鳴らさない */
export type SoundscapeParams = Record<Sound, number>;

export function toSoundscapeParams(state: EnvironmentState): SoundscapeParams {
  const s = normalizeState(state);
  const wind = windFor(s);
  const rain = s.weather === 'rain' ? s.intensity : 0;

  const params: SoundscapeParams = {
    rain: s.weather === 'rain' ? SOUND.rain.min + (SOUND.rain.max - SOUND.rain.min) * rain : 0,
    wind: wind < SOUND.wind.threshold ? 0 : SOUND.wind.gain * wind,
    waves: s.place === 'coast' ? SOUND.waves.base + SOUND.waves.perWind * wind : 0,
    stream:
      SOUND.stream.byPlace[s.place] > 0
        ? SOUND.stream.byPlace[s.place] + SOUND.stream.perRain * rain
        : 0,
  };
  for (const sound of SOUNDS) {
    params[sound] = clamp01(params[sound]);
  }
  return params;
}
