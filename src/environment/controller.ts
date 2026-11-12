/**
 * 体験の中の環境を持ち、時間を進め、切り替えの移り変わりを作る（Issue #8）。
 *
 * 利用者の選択（場所と天気）と、体験の開始からの経過時間を持つ。選択を変えると、
 * その時点の風景と音を出発点にして、TRANSITION_SECONDS かけて新しい選択の値へ補間する。
 * 時刻と雨の強さは補間の間も進み続ける。
 */

import { blendSceneParams, blendSoundscapeParams, easeInOut } from './blend.js';
import { environmentAt } from './clock.js';
import { TRANSITION_SECONDS } from './config.js';
import { type SceneParams, toSceneParams } from './scene-params.js';
import { type SoundscapeParams, toSoundscapeParams } from './soundscape-params.js';
import type { EnvironmentState, UserSelection } from './state.js';

export class EnvironmentController {
  private current: UserSelection;
  private elapsed = 0;
  private sinceChange = Number.POSITIVE_INFINITY;
  private fromScene: SceneParams | null = null;
  private fromSound: SoundscapeParams | null = null;

  constructor(
    initial: UserSelection,
    readonly seed: number,
  ) {
    this.current = { ...initial };
  }

  get selection(): Readonly<UserSelection> {
    return this.current;
  }

  get elapsedSeconds(): number {
    return this.elapsed;
  }

  /** 切り替えの移り変わりの途中なら true */
  get transitioning(): boolean {
    return this.sinceChange < TRANSITION_SECONDS;
  }

  /** 経過時間を進める */
  advance(deltaSeconds: number): void {
    this.elapsed += deltaSeconds;
    this.sinceChange += deltaSeconds;
  }

  /** 経過時間を直接決める（開発中の確認用） */
  setElapsed(seconds: number): void {
    this.elapsed = seconds;
  }

  /** 場所か天気を切り替える。同じ選択なら何もしない */
  select(next: Partial<UserSelection>): void {
    const merged = { ...this.current, ...next };
    if (merged.place === this.current.place && merged.weather === this.current.weather) {
      return;
    }
    // 移り変わりの途中で切り替えても飛ばないよう、今見えている値を出発点にする
    this.fromScene = this.sceneParams();
    this.fromSound = this.soundscapeParams();
    this.current = merged;
    this.sinceChange = 0;
  }

  /** 今の選択と経過時間から組み立てた環境（移り変わりは含まない） */
  state(): EnvironmentState {
    return environmentAt(this.current, this.elapsed, this.seed);
  }

  /** 今見せる風景のパラメーター。移り変わりの途中なら補間した値 */
  sceneParams(): SceneParams {
    const target = toSceneParams(this.state());
    if (!this.transitioning || this.fromScene == null) return target;
    return blendSceneParams(this.fromScene, target, easeInOut(this.sinceChange / TRANSITION_SECONDS));
  }

  /** 今鳴らす自然音の音量。移り変わりの途中なら補間した値 */
  soundscapeParams(): SoundscapeParams {
    const target = toSoundscapeParams(this.state());
    if (!this.transitioning || this.fromSound == null) return target;
    return blendSoundscapeParams(
      this.fromSound,
      target,
      easeInOut(this.sinceChange / TRANSITION_SECONDS),
    );
  }
}
