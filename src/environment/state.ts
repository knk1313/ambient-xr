/**
 * 環境の入力（Issue #6）。
 *
 * 利用者が選ぶのは場所と天気だけである（UserSelection）。時刻は体験の開始からの経過時間で進み、
 * 雨の強さは時間とともに乱数でゆらぐ（clock.ts）。風景と自然音への変換は、それらをまとめた
 * EnvironmentState を受け取る。
 * このディレクトリのファイルは @iwsdk/core に依存させない。Node だけで単体テストできるようにするため。
 */

export const PLACES = ['forest', 'coast'] as const;
/** 場所。森と海辺 */
export type Place = (typeof PLACES)[number];

export const WEATHERS = ['clear', 'rain'] as const;
/** 天気。晴れと雨 */
export type Weather = (typeof WEATHERS)[number];

/** 時間帯。利用者には選ばせず、時刻から求める */
export type TimePeriod = 'morning' | 'day' | 'evening' | 'night';

/** 利用者が VR 空間の中で選ぶもの */
export interface UserSelection {
  place: Place;
  weather: Weather;
}

export interface EnvironmentState extends UserSelection {
  /** 時刻（時）。0 以上 24 未満の連続した値で、12.5 は 12時30分 */
  hour: number;
  /** 雨の強さ（0〜1）。晴れのときは使わない（normalizeState で 0 にする） */
  intensity: number;
}

import { clamp01 } from '../lib/math.js';

/** 時刻を 0 以上 24 未満に回す */
export const wrapHour = (hour: number): number => ((hour % 24) + 24) % 24;

/** 時刻を 0 以上 24 未満に回し、強さを 0〜1 に収める。晴れの強さは 0 にする */
export function normalizeState(state: EnvironmentState): EnvironmentState {
  const hour = wrapHour(state.hour);
  const intensity = state.weather === 'clear' ? 0 : clamp01(state.intensity);
  return { ...state, hour, intensity };
}

/** 時刻から時間帯を求める。朝は 5〜10時、昼は 10〜16時、夕は 16〜19時、それ以外は夜 */
export function periodForHour(hour: number): TimePeriod {
  const h = wrapHour(hour);
  if (h >= 5 && h < 10) return 'morning';
  if (h >= 10 && h < 16) return 'day';
  if (h >= 16 && h < 19) return 'evening';
  return 'night';
}
