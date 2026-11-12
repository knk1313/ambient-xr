/**
 * 体験の中で1つだけ使う、自然音のエンジン。SoundscapeSystem が動かし、開発用の関数が状態を読む
 */

import { SoundscapeEngine } from '../audio/engine.js';

let engine: SoundscapeEngine | null = null;

/** エンジンを返す。最初に呼ばれたときに作る（AudioContext は、音を始めるまで止まった状態で作られる） */
export function soundscape(): SoundscapeEngine {
  engine ??= new SoundscapeEngine();
  return engine;
}
