/**
 * 環境から風景と自然音への対応表（Issue #6）。
 *
 * コードを読まずに調整できるよう、値だけをここに置く。色は 0〜1 の RGB。
 */

import type { Place, Weather } from './state.js';

export type Rgb = readonly [number, number, number];

/** 時刻ごとの値。間は線形に補間し、24時は0時につなぐ */
export type HourKeyframes<T> = readonly (readonly [hour: number, value: T])[];

/** 環境を変えたとき、風景と音が移り変わるのにかける秒数。#8 と #11 で共通に使う */
export const TRANSITION_SECONDS = 4;

/** 空の色（天頂と地平線）。晴れのときの色で、雲が多いほど灰色に寄せる */
export const SKY_KEYFRAMES: HourKeyframes<{ zenith: Rgb; horizon: Rgb }> = [
  [0, { zenith: [0.01, 0.02, 0.06], horizon: [0.03, 0.05, 0.12] }],
  [4.5, { zenith: [0.02, 0.03, 0.09], horizon: [0.06, 0.07, 0.16] }],
  [5.5, { zenith: [0.08, 0.1, 0.25], horizon: [0.45, 0.3, 0.38] }],
  [6.5, { zenith: [0.3, 0.45, 0.75], horizon: [0.95, 0.65, 0.45] }],
  [9, { zenith: [0.25, 0.5, 0.9], horizon: [0.7, 0.82, 0.95] }],
  [15, { zenith: [0.25, 0.5, 0.9], horizon: [0.7, 0.82, 0.95] }],
  [17.5, { zenith: [0.25, 0.35, 0.65], horizon: [0.98, 0.6, 0.35] }],
  [18.5, { zenith: [0.08, 0.1, 0.28], horizon: [0.45, 0.25, 0.3] }],
  [20, { zenith: [0.01, 0.02, 0.06], horizon: [0.03, 0.05, 0.12] }],
];

/** 雲が最も多いときの空の色 */
export const OVERCAST_SKY: Rgb = [0.55, 0.57, 0.6];

/** 太陽の動き。日の出の時刻と、南中のときの高度（度）。日の入りは日の出の12時間後 */
export const SUN = { sunrise: 6, maxElevation: 60 } as const;

/** 太陽の光の色。地平線の近く（高度 0度）と高い位置（highElevation 度以上） */
export const SUN_COLOR = {
  low: [1, 0.55, 0.3] as Rgb,
  high: [1, 0.97, 0.92] as Rgb,
  highElevation: 30,
} as const;

/** 月の光の強さ（太陽の光を 1 としたとき）と色 */
export const MOON = { intensity: 0.12, color: [0.6, 0.7, 1] as Rgb } as const;

/** 環境光の強さ。夜の最小値と、昼の最大値 */
export const AMBIENT = { night: 0.05, day: 0.45 } as const;

/** 天気ごとの雲の量（0〜1）。強さ 0 のときの値と、強さ 1 で足す値 */
export const CLOUD_COVER: Record<Weather, { base: number; perIntensity: number }> = {
  clear: { base: 0, perIntensity: 0 },
  cloudy: { base: 0.4, perIntensity: 0.5 },
  rain: { base: 0.7, perIntensity: 0.3 },
  snow: { base: 0.6, perIntensity: 0.3 },
  fog: { base: 0.5, perIntensity: 0 },
};

/** 雲が最も多いとき、太陽の光をどれだけ減らすか */
export const CLOUD_DIMMING = 0.7;

/** 霧の濃さ（Three.js の FogExp2 の density）。強さ 0 のときの値と、強さ 1 で足す値 */
export const FOG_DENSITY: Record<Weather, { base: number; perIntensity: number }> = {
  clear: { base: 0.001, perIntensity: 0 },
  cloudy: { base: 0.003, perIntensity: 0.002 },
  rain: { base: 0.005, perIntensity: 0.015 },
  snow: { base: 0.01, perIntensity: 0.03 },
  fog: { base: 0.02, perIntensity: 0.08 },
};

/** 風の強さ（0〜1）。場所ごとの基本の値 */
export const WIND_BY_PLACE: Record<Place, number> = {
  forest: 0.15,
  coast: 0.5,
  mountain: 0.6,
  river: 0.2,
};

/** 風の強さに、天気が強さ 1 のときに足す値 */
export const WIND_BY_WEATHER: Record<Weather, number> = {
  clear: 0,
  cloudy: 0.1,
  rain: 0.3,
  snow: 0.2,
  fog: -0.1,
};

/** 自然音の音量（0〜1）の対応 */
export const SOUND = {
  rain: { min: 0.25, max: 1 },
  /** 風がこの値より弱いときは、風の音を鳴らさない */
  wind: { threshold: 0.05, gain: 0.8 },
  waves: { base: 0.6, perWind: 0.4 },
  stream: {
    byPlace: { forest: 0.35, coast: 0, mountain: 0, river: 0.9 } as Record<Place, number>,
    /** 雨が強さ 1 のときに足す値。川の水が増える */
    perRain: 0.1,
  },
  birds: {
    byPlace: { forest: 1, coast: 0.2, mountain: 0.5, river: 0.7 } as Record<Place, number>,
    /** 時刻ごとの鳴く量。夜明けにいちばん鳴く */
    byHour: [
      [0, 0],
      [4.5, 0],
      [5.5, 1],
      [8, 1],
      [10, 0.5],
      [16, 0.5],
      [18, 0.3],
      [19.5, 0],
    ] as HourKeyframes<number>,
  },
  insects: {
    byPlace: { forest: 1, coast: 0.2, mountain: 0.4, river: 0.8 } as Record<Place, number>,
    /** 時刻ごとの鳴く量。夕方から夜に鳴く */
    byHour: [
      [0, 1],
      [4, 1],
      [6, 0.2],
      [16, 0.2],
      [18.5, 1],
    ] as HourKeyframes<number>,
  },
} as const;

/** 生き物の鳴く量に掛ける、天気ごとの係数。雨と雪は強さで変わる */
export const CREATURE_WEATHER: Record<
  'birds' | 'insects',
  Record<Weather, (intensity: number) => number>
> = {
  birds: {
    clear: () => 1,
    cloudy: () => 0.8,
    fog: () => 0.6,
    rain: (i) => 1 - 0.9 * i,
    snow: (i) => 0.3 * (1 - i),
  },
  insects: {
    clear: () => 1,
    cloudy: () => 0.9,
    fog: () => 0.7,
    rain: (i) => 1 - i,
    snow: () => 0,
  },
};
