/**
 * 自然音の調整の値（Issue #11）。コードを読まずに調整できるよう、値だけをここに置く。
 * 音どうしの釣り合いは、実機で聞いて決める（#13）
 */

import type { Sound } from '../environment/soundscape-params.js';

export interface SoundTuning {
  /** 基本の音量。自然音のパラメーター（0〜1）にこれを掛ける */
  mix: number;
  /**
   * 音量が下がり始める距離（m）。波や風のように広い範囲から聞こえる音は大きくし、遠くても小さくなりすぎないようにする。
   * 距離による下がり方は inverse（refDistance / 距離）
   */
  refDistance: number;
}

export const SOUND_TUNING: Record<Sound, SoundTuning> = {
  rain: { mix: 0.9, refDistance: 3 },
  wind: { mix: 0.6, refDistance: 15 },
  waves: { mix: 0.9, refDistance: 12 },
  stream: { mix: 0.6, refDistance: 8 },
  birds: { mix: 0.35, refDistance: 8 },
  insects: { mix: 0.2, refDistance: 3 },
};

/** 利用者の耳の高さ（m）。ステレオの経路で、距離による音量の下がり方を見積もるのに使う */
export const EAR_HEIGHT = 1.6;
/** 音が聞こえなくなる距離（m）。これより遠くでは、音量はそれ以上下がらない */
export const MAX_DISTANCE = 60;
/** 音量を変えるときの時定数（秒）。小刻みに書き換えても、音がぷつぷつ切れないようにする */
export const GAIN_SMOOTHING = 0.15;
/** 空間とステレオを切り替えるときにかける秒数 */
export const MODE_FADE = 0.3;
