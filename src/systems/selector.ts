import {
  createSystem,
  type Entity,
  loadUIKitMLAsset,
  RayInteractable,
  type UIKitMLAsset,
  Vector3,
} from '@iwsdk/core';
import type { Place, Weather } from '../environment/state.js';
import { environment } from '../runtime/environment.js';
import { nearPebble } from '../runtime/pebbles.js';
import { uiState } from '../runtime/ui-state.js';
import { placeInFront } from './head.js';
import { isSkyGrab } from './sky-grab.js';

/** パネルの大きさの倍率。UIKit の単位は cm なので、幅約380 → 約38cm */
const PANEL_SCALE = 0.1;
/** 頭からパネルまでの距離（m）と、目の高さから下げる量（m）。胸の高さの少し前に出す */
const PANEL_DISTANCE = 0.55;
const PANEL_DROP = 0.3;
/** 何も選ばなかったときに、パネルを消すまでの秒数 */
const AUTO_CLOSE_SECONDS = 5;
/** パネルを開いた直後のクリックを無視する秒数。開いたのと同じ押し込みで、ボタンまで押さないようにする */
const OPEN_GUARD_SECONDS = 0.3;

const CHOICES = [
  { id: 'place-forest', select: { place: 'forest' as Place } },
  { id: 'place-coast', select: { place: 'coast' as Place } },
  { id: 'weather-clear', select: { weather: 'clear' as Weather } },
  { id: 'weather-rain', select: { weather: 'rain' as Weather } },
] as const;

type ButtonLike = {
  setProperties(props: Record<string, unknown>): void;
  addEventListener(type: 'click', listener: () => void): void;
  removeEventListener(type: 'click', listener: () => void): void;
};

/**
 * 場所と天気を選ぶパネル（Issue #12）。
 *
 * 選んでいないときは何も出さない。コントローラーのトリガーかハンドトラッキングのピンチ（WebXR の select）で
 * 目の前に出し（空に向けたときは出さず、空をつかむ操作にする）、選んだらすぐ消す。何も選ばなくても AUTO_CLOSE_SECONDS で消す。
 * 場所を切り替えるとシーンが入れ替わるため、パネルは persistent なエンティティにして残す
 */
export class SelectorSystem extends createSystem({}) {
  private panel: UIKitMLAsset | null = null;
  private entity: Entity | null = null;
  private buttons = new Map<string, ButtonLike & { getWorldPosition?(v: Vector3): Vector3 }>();
  private exitButton: (ButtonLike & { getWorldPosition?(v: Vector3): Vector3 }) | null = null;
  private open = false;
  /** パネルを読み込む前にトリガーが押されたら true。読み込めたらすぐ開く */
  private openRequested = false;
  private sinceOpen = 0;
  private session: XRSession | null = null;
  private readonly onSelectStart = (event: XRInputSourceEvent) => this.handleSelectStart(event.inputSource);
  private readonly head = new Vector3();
  private readonly grip = new Vector3();
  /** パネルを開いたときに呼ぶ。最初の案内（HintSystem）を消すのに使う */
  static onOpen: (() => void) | null = null;

  init(): void {
    loadUIKitMLAsset('selector-panel')
      .then((panel) => this.setUp(panel))
      .catch((error: unknown) => console.error('[ambient] 選ぶパネルを読み込めなかった', error));
    this.cleanupFuncs.push(() => this.session?.removeEventListener('selectstart', this.onSelectStart));
  }

  private setUp(panel: UIKitMLAsset): void {
    panel.name = 'SelectorPanel';
    panel.scale.setScalar(PANEL_SCALE);
    panel.visible = false;
    this.panel = panel;
    this.entity = this.world.createTransformEntity(panel, { persistent: true });
    for (const choice of CHOICES) {
      const button = panel.requireElementById(choice.id) as unknown as ButtonLike;
      const onClick = () => this.choose(choice.select);
      button.addEventListener('click', onClick);
      this.cleanupFuncs.push(() => button.removeEventListener('click', onClick));
      this.buttons.set(choice.id, button);
    }
    // VR を終えるボタン。ブラウザーの画面に戻る（XR のセッションが終わると、update が close する）
    const exit = panel.requireElementById('exit-xr') as unknown as ButtonLike & { getWorldPosition?(v: Vector3): Vector3 };
    this.exitButton = exit;
    const onExit = () => this.exitXR();
    exit.addEventListener('click', onExit);
    this.cleanupFuncs.push(() => exit.removeEventListener('click', onExit));
    this.cleanupFuncs.push(() => this.entity?.dispose());
    this.refreshButtons();
    if (this.openRequested) this.show();
  }

  update(delta: number): void {
    // XR のセッションが始まるたびに、select の始まりを聞き直す
    const session = this.world.session ?? null;
    if (session !== this.session) {
      this.session?.removeEventListener('selectstart', this.onSelectStart);
      session?.addEventListener('selectstart', this.onSelectStart);
      this.session = session;
      if (session == null) this.close();
    }
    if (!this.open) return;
    this.sinceOpen += delta;
    if (this.sinceOpen >= AUTO_CLOSE_SECONDS) this.close();
  }

  private handleSelectStart(source: XRInputSource): void {
    // 空に向けた押し込みは、空をつかんで時刻を回す操作（SkyGrabSystem）に譲る
    if (this.open || isSkyGrab(source, this.player.raySpaces, this.head)) return;
    // 小石をつまんだとき（ハンドトラッキングのピンチ）は、石を拾う操作に譲る
    const side = source.handedness === 'left' ? 'left' : 'right';
    this.player.gripSpaces[side].getWorldPosition(this.grip);
    if (nearPebble(this.grip.x, this.grip.y, this.grip.z)) return;
    this.show();
  }

  private show(): void {
    if (this.panel == null || this.entity == null) {
      this.openRequested = true;
      return;
    }
    this.openRequested = false;
    placeInFront(this.panel, this.player.head, this.head, PANEL_DISTANCE, PANEL_DROP);
    this.refreshButtons();
    this.panel.visible = true;
    if (!this.entity.hasComponent(RayInteractable)) this.entity.addComponent(RayInteractable);
    this.open = true;
    this.sinceOpen = 0;
    uiState.selectorOpen = true;
    this.panel.updateWorldMatrix(true, true);
    for (const [id, button] of this.buttons) {
      const p = button.getWorldPosition?.(new Vector3());
      if (p) uiState.buttons[id] = [p.x, p.y, p.z];
    }
    const exit = this.exitButton?.getWorldPosition?.(new Vector3());
    if (exit) uiState.buttons['exit-xr'] = [exit.x, exit.y, exit.z];
    SelectorSystem.onOpen?.();
  }

  private close(): void {
    if (this.panel == null || this.entity == null) return;
    this.panel.visible = false;
    // 見えないパネルにレイが当たらないよう、操作の対象から外す
    if (this.entity.hasComponent(RayInteractable)) this.entity.removeComponent(RayInteractable);
    this.open = false;
    uiState.selectorOpen = false;
  }

  private choose(select: { place?: Place; weather?: Weather }): void {
    if (!this.open || this.sinceOpen < OPEN_GUARD_SECONDS) return;
    environment.select(select);
    this.refreshButtons();
    this.close();
  }

  private exitXR(): void {
    if (!this.open || this.sinceOpen < OPEN_GUARD_SECONDS) return;
    this.close();
    this.world.session?.end().catch(() => {});
  }

  /** 今の選択の方のボタンを primary にし、もう一方を tertiary にする */
  private refreshButtons(): void {
    const { place, weather } = environment.selection;
    const selected = new Set([`place-${place}`, `weather-${weather}`]);
    for (const [id, button] of this.buttons) {
      button.setProperties({ variant: selected.has(id) ? 'primary' : 'tertiary' });
    }
  }
}
