/**
 * 環境から、風景の演出のパラメーターを作る（Issue #6）。#8 の空・光・霧・粒子がこれを使う。
 */

import {
  AMBIENT,
  CLOUD_COVER,
  CLOUD_DIMMING,
  FOG_DENSITY,
  MOON,
  OVERCAST_SKY,
  type Rgb,
  SKY_KEYFRAMES,
  SUN,
  SUN_COLOR,
  WIND_BY_PLACE,
  WIND_BY_WEATHER,
} from './config.js';
import { clamp01, lerpRgb } from '../lib/math.js';
import { sampleSky } from './keyframes.js';
import {
  type EnvironmentState,
  normalizeState,
  periodForHour,
  type TimePeriod,
  wrapHour,
} from './state.js';

/** 太陽が地平線の下のこの角度（度）に沈むまでは、空に明るさを残す（市民薄明） */
const TWILIGHT_DEG = 6;

/** 天体の位置。方位は北を 0度、東を 90度とする時計回りの角度、高度は地平線を 0度とする角度 */
export interface CelestialPosition {
  azimuthDeg: number;
  elevationDeg: number;
}

export interface SceneParams {
  period: TimePeriod;
  sky: { zenith: Rgb; horizon: Rgb };
  sun: CelestialPosition & { intensity: number; color: Rgb };
  moon: CelestialPosition & { intensity: number; color: Rgb };
  ambientIntensity: number;
  /** 雲の量（0〜1） */
  cloudCover: number;
  /** Three.js の FogExp2 の density */
  fogDensity: number;
  precipitation: { kind: 'none' | 'rain'; amount: number };
  /** 風の強さ（0〜1）。場所と天気から求める。木の揺れ、雨の降る角度、風の音に使う */
  wind: number;
}

/**
 * 太陽の位置。日の出に東、南中に南、日の入りに西を通り、夜は地平線の下を回る。
 * 季節は扱わず、昼と夜を12時間ずつにする
 */
export function sunPosition(hour: number): CelestialPosition {
  // 日の出からの経過を、24時間で一周する 0〜1 の値にする
  const t = wrapHour(hour - SUN.sunrise) / 24;
  return {
    azimuthDeg: (90 + t * 360) % 360,
    elevationDeg: SUN.maxElevation * Math.sin(2 * Math.PI * t),
  };
}

/**
 * 太陽の向き（単位ベクトル、北 = -Z、東 = +X）を out に書く。sunPosition と同じ動きで、オブジェクトを作らない。
 * 空の太陽と月の円盤（CelestialSystem）が毎フレーム使う。月の向きは hour + 12 で求める
 */
export function writeSunDirection(hour: number, out: { [index: number]: number }): void {
  const t = wrapHour(hour - SUN.sunrise) / 24;
  const az = ((90 + t * 360) * Math.PI) / 180;
  const el = (SUN.maxElevation * Math.sin(2 * Math.PI * t) * Math.PI) / 180;
  out[0] = Math.sin(az) * Math.cos(el);
  out[1] = Math.sin(el);
  out[2] = -Math.cos(az) * Math.cos(el);
}

export function windFor(state: EnvironmentState): number {
  const s = normalizeState(state);
  return clamp01(WIND_BY_PLACE[s.place] + WIND_BY_WEATHER[s.weather] * s.intensity);
}

export function toSceneParams(state: EnvironmentState): SceneParams {
  const s = normalizeState(state);
  const cloud = CLOUD_COVER[s.weather];
  const cloudCover = clamp01(cloud.base + cloud.perIntensity * s.intensity);

  const clearSky = sampleSky(SKY_KEYFRAMES, s.hour);
  const sun = sunPosition(s.hour);
  // 空の明るさ（0〜1）。日の入りの後も、太陽が地平線の 6度下に沈むまで（薄明）は明るさを残す。
  // 夜は灰色に寄せすぎると明るくなるため、この明るさに合わせて曇りの色を暗くする
  const daylight = clamp01(
    Math.sin((Math.max(0, sun.elevationDeg + TWILIGHT_DEG) * Math.PI) / 180) * 2.5,
  );
  const overcast = lerpRgb([0.03, 0.03, 0.04], OVERCAST_SKY, daylight);
  const sky = {
    zenith: lerpRgb(clearSky.zenith, overcast, cloudCover * 0.8),
    horizon: lerpRgb(clearSky.horizon, overcast, cloudCover * 0.8),
  };

  const sunHeight = Math.max(0, Math.sin((sun.elevationDeg * Math.PI) / 180));
  const sunIntensity = sunHeight * (1 - CLOUD_DIMMING * cloudCover);
  const sunColor = lerpRgb(
    SUN_COLOR.low,
    SUN_COLOR.high,
    clamp01(sun.elevationDeg / SUN_COLOR.highElevation),
  );

  const moon = sunPosition(s.hour + 12);
  const moonHeight = Math.max(0, Math.sin((moon.elevationDeg * Math.PI) / 180));
  const moonIntensity = MOON.intensity * moonHeight * (1 - CLOUD_DIMMING * cloudCover);

  const fog = FOG_DENSITY[s.weather];
  const precipitationKind = s.weather === 'rain' ? 'rain' : 'none';

  return {
    period: periodForHour(s.hour),
    sky,
    sun: { ...sun, intensity: sunIntensity, color: sunColor },
    moon: { ...moon, intensity: moonIntensity, color: MOON.color },
    ambientIntensity: AMBIENT.night + (AMBIENT.day - AMBIENT.night) * daylight * (1 - 0.4 * cloudCover),
    cloudCover,
    fogDensity: fog.base + fog.perIntensity * s.intensity,
    precipitation: {
      kind: precipitationKind,
      amount: precipitationKind === 'none' ? 0 : s.intensity,
    },
    wind: windFor(s),
  };
}
