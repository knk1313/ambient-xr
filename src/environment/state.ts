/**
 * 利用者が VR 空間の中で選ぶ環境の入力（Issue #6）。
 *
 * 旧作の ambient の入力から、現在地（緯度・経度・標高）、気温、取得元を外し、
 * 降水の有無を天気の強さに置き換えた。風の強さは、場所と天気から求める（scene-params.ts）。
 * このディレクトリのファイルは @iwsdk/core に依存させない。Node だけで単体テストできるようにするため。
 */

export const PLACES = ['forest', 'coast', 'mountain', 'river'] as const;
/** 場所。森、海辺、山の上、川辺 */
export type Place = (typeof PLACES)[number];

export const WEATHERS = ['clear', 'cloudy', 'rain', 'snow', 'fog'] as const;
/** 天気。雷雨は入れない */
export type Weather = (typeof WEATHERS)[number];

/** 時間帯。利用者には選ばせず、時刻から求める */
export type TimePeriod = 'morning' | 'day' | 'evening' | 'night';

export interface EnvironmentState {
  place: Place;
  /** 時刻（時）。0 以上 24 未満の連続した値で、12.5 は 12時30分 */
  hour: number;
  weather: Weather;
  /**
   * 天気の強さ（0〜1）。雨と雪は降る量、曇りは雲の厚さ、霧は濃さを表す。
   * 晴れのときは使わない（normalizeState で 0 にする）
   */
  intensity: number;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** 時刻を 0 以上 24 未満に回し、強さを 0〜1 に収める。晴れの強さは 0 にする */
export function normalizeState(state: EnvironmentState): EnvironmentState {
  const hour = ((state.hour % 24) + 24) % 24;
  const intensity = state.weather === 'clear' ? 0 : clamp01(state.intensity);
  return { ...state, hour, intensity };
}

/** 時刻から時間帯を求める。朝は 5〜10時、昼は 10〜16時、夕は 16〜19時、それ以外は夜 */
export function periodForHour(hour: number): TimePeriod {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 5 && h < 10) return 'morning';
  if (h >= 10 && h < 16) return 'day';
  if (h >= 16 && h < 19) return 'evening';
  return 'night';
}
