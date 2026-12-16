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
  // 鳥と虫は録音（−24 LUFS にそろえたもの）に合わせた値。小川の約半分の大きさになる
  birds: { mix: 1.4, refDistance: 8 },
  insects: { mix: 0.4, refDistance: 3 },
};

/**
 * 録音で鳴らす音と、その録音のファイル（public/ からの場所）。ここにない音は、API の音（MODEL_SOUNDS）か、手続きで作る仮の音で鳴らす。
 * 出典は CREDITS.md に書く（Issue #7）
 */
export const RECORDINGS: Partial<Record<Sound, string>> = {
  birds: 'audio/birds-forest.ogg',
  insects: 'audio/insects-night.ogg',
};

/** 利用者の耳の高さ（m）。ステレオの経路で、距離による音量の下がり方を見積もるのに使う */
export const EAR_HEIGHT = 1.6;
/** 音が聞こえなくなる距離（m）。これより遠くでは、音量はそれ以上下がらない */
export const MAX_DISTANCE = 60;
/** 音量を変えるときの時定数（秒）。小刻みに書き換えても、音がぷつぷつ切れないようにする */
export const GAIN_SMOOTHING = 0.15;
/** 空間とステレオを切り替えるときにかける秒数 */
export const MODE_FADE = 0.3;

/**
 * nature-audio-gen の API で生成した音を鳴らす音（Issue #15）。API につながらないときは、手続きで作る仮の音で鳴らす
 */
export const MODEL_SOUNDS: readonly Sound[] = ['rain', 'wind', 'waves', 'stream'];

/** API の WebSocket の場所。ページの URL の ?audio-api= か、環境変数 VITE_NATURE_AUDIO_URL で変えられる */
export const DEFAULT_AUDIO_API = 'ws://localhost:8765';

/** API から受け取る音のため方 */
export const STREAM = {
  /** 先に受け取っておく長さ（秒）。通信が一時的に遅れても、この長さまでは途切れない */
  bufferSeconds: 1.5,
  /** 鳴らし始める（足りなくなった後に再び鳴らす）までにためる長さ（秒） */
  startSeconds: 0.5,
  /** AudioWorklet にためられる長さ（秒） */
  capacitySeconds: 6,
  /** つないでから、音の形式が届くまで待つ秒数。過ぎたら仮の音にする */
  connectTimeoutSeconds: 5,
  /** 天気の強さを API に送り直す、最小の変化 */
  intensityStep: 0.02,
};
