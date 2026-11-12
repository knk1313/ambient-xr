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
import type { EnvironmentState, Place, UserSelection } from './state.js';

export class EnvironmentController {
  private current: UserSelection;
  private elapsed = 0;
  private sinceChange = Number.POSITIVE_INFINITY;
  private sincePlaceChange = Number.POSITIVE_INFINITY;
  private fromScene: SceneParams | null = null;
  private fromSound: SoundscapeParams | null = null;
  /** 新しい場所のシーンを読み込んでいる間 true。霧を最も濃いところで止めておく */
  private placeHeld = false;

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
    this.sincePlaceChange += deltaSeconds;
    // シーンを読み込み終えるまで、霧は最も濃いところ（真ん中）から先へ進めない
    if (this.placeHeld) this.sincePlaceChange = Math.min(this.sincePlaceChange, TRANSITION_SECONDS / 2);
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
    if (merged.place !== this.current.place) this.sincePlaceChange = 0;
    this.current = merged;
    this.sinceChange = 0;
  }

  /**
   * 新しい場所のシーンを読み込んでいる間は true にする（PlaceSystem が呼ぶ）。
   * 読み込みが遅くても、霧が晴れて元の場所が見えてしまわないようにする
   */
  holdPlaceChange(hold: boolean): void {
    this.placeHeld = hold;
  }

  /**
   * 場所の切り替えをやめ、place に戻す（新しいシーンを読み込めなかったとき）。
   * 霧は最も濃いところから晴らし、風景と音は今見えている値から元の場所へ移る
   */
  cancelPlaceChange(place: Place): void {
    this.fromScene = this.sceneParams();
    this.fromSound = this.soundscapeParams();
    this.current = { ...this.current, place };
    this.sinceChange = 0;
    this.placeHeld = false;
    this.sincePlaceChange = Math.min(this.sincePlaceChange, TRANSITION_SECONDS / 2);
  }

  /**
   * 場所の切り替えの進み具合（0〜1）。切り替えの途中でなければ null。
   * 場所は別のシーンなので補間できない。前半で霧を濃くし、半分で次のシーンに入れ替え、後半で霧を晴らす
   */
  placeProgress(): number | null {
    if (this.sincePlaceChange >= TRANSITION_SECONDS) return null;
    return this.sincePlaceChange / TRANSITION_SECONDS;
  }

  /** 場所の切り替えで景色を隠す霧の濃さ（0〜1）。切り替えの真ん中で 1 になる */
  placeVeil(): number {
    const p = this.placeProgress();
    return p == null ? 0 : Math.sin(Math.PI * p);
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
