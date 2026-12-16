import { CLOCK } from '../environment/config.js';
import { type UserSelection, wrapHour } from '../environment/state.js';
import type { AudioMode, SourceKind } from '../audio/engine.js';
import { loadedRecordings } from '../audio/sample.js';
import type { Sound } from '../environment/soundscape-params.js';
import { PebbleSystem } from '../systems/pebbles.js';
import { soundscape } from './audio.js';
import { environment } from './environment.js';
import { uiState } from './ui-state.js';

/**
 * 開発中だけ、ブラウザーのコンソールや IWSDK の CLI から環境を変えられるようにする。
 * 操作の UI（#12）ができるまでの確認用
 *
 * 例：`ambient.select({ weather: 'rain' })`、`ambient.setHour(18)`
 */
export function installDevHooks(): void {
  const hooks = {
    select: (next: Partial<UserSelection>) => environment.select(next),
    /** 時刻を直接決める。経過時間を、12時から数えた秒数に置き換える */
    setHour: (hour: number) => environment.setElapsed(wrapHour(hour - CLOCK.startHour) * CLOCK.secondsPerHour),
    state: () => environment.state(),
    scene: () => environment.sceneParams(),
    /** 場所の切り替えで景色を隠す霧の濃さ（0〜1） */
    veil: () => environment.placeVeil(),
    /** 操作の UI の状態（パネルが開いているか、案内の段階、ボタンの位置） */
    ui: () => uiState,
    /** 自然音の状態（鳴っているか、空間かステレオか、左右の耳の音の大きさ） */
    audio: () => ({
      running: soundscape().running,
      mode: soundscape().mode,
      recordings: [...loadedRecordings],
      /** 雨・風・波・川の音の出どころ（model はモデル、local は仮の音）、生成する場所、モデルの音の状態 */
      source: soundscape().sourceKind,
      backend: soundscape().backend,
      streams: soundscape().streamStatus(),
      /** HRTF の処理につながっている点の数（鳴っていない点は外す） */
      activeVoices: soundscape().activeVoices,
      ...soundscape().levels(),
    }),
    /** 1つの音だけを鳴らす（例：'rain'）。null ですべてに戻す */
    solo: (sound: Sound | null) => soundscape().solo(sound),
    /** 空間に置いて鳴らすか（spatial）、ステレオで鳴らすか（stereo）を切り替える */
    setAudioMode: (mode: AudioMode) => soundscape().setMode(mode),
    /** 雨・風・波・川を、モデルの音（model）と手続きで作る仮の音（local）で切り替える */
    setSource: (kind: SourceKind) => soundscape().setSourceKind(kind),
    /** 開発中の確かめ用：i 番目の小石を、位置 at から速さ v で投げる */
    throwPebble: (i: number, at: [number, number, number], v: [number, number, number]) => PebbleSystem.throwPebble?.(i, at, v),
    /** 音を始める（自動の確かめで、クリックの代わりに使う） */
    startAudio: () => soundscape().resume(),
  };
  (window as unknown as { ambient: typeof hooks }).ambient = hooks;
}
