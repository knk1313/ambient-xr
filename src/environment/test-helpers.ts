import type { EnvironmentState } from './state.js';

/** テスト用の環境。指定しない項目は、森・12時・晴れにする */
export const env = (overrides: Partial<EnvironmentState>): EnvironmentState => ({
  place: 'forest',
  hour: 12,
  weather: 'clear',
  intensity: 0,
  ...overrides,
});

/** 色の明るさ（相対輝度） */
export const luminance = ([r, g, b]: readonly [number, number, number]): number =>
  0.2126 * r + 0.7152 * g + 0.0722 * b;
