import {
  CanvasTexture,
  createSystem,
  type Entity,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
} from '@iwsdk/core';
import { uiState } from '../runtime/ui-state.js';
import { placeInFront } from './placement.js';
import { SelectorSystem } from './selector.js';

const TEXT = 'トリガー（つまむ）で、場所と天気を選べます';
/** XR のセッションが始まってから案内を出すまでの秒数と、出しておく秒数 */
const DELAY_SECONDS = 3;
const SHOW_SECONDS = 10;
/** 現れるときと消えるときにかける秒数 */
const FADE_SECONDS = 0.5;
/** 頭からの距離（m）と、目の高さから下げる量（m）。幅（m） */
const DISTANCE = 1.2;
const DROP = 0.03;
const WIDTH = 0.85;

/**
 * 最初に一度だけ出す操作の案内（Issue #12）。
 *
 * UIKit の標準の字体には日本語の字形がないため、Canvas にブラウザーの字体で描いて板に貼る。
 * パネルを一度開くか、SHOW_SECONDS たったら消し、それ以降は出さない
 */
export class HintSystem extends createSystem({}) {
  private mesh!: Mesh;
  private material!: MeshBasicMaterial;
  private entity!: Entity;
  private readonly head = new Vector3();
  private state: 'waiting' | 'showing' | 'hiding' | 'done' = 'waiting';
  private elapsed = 0;

  init(): void {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 128;
    const context = canvas.getContext('2d');
    if (context == null) {
      this.state = 'done';
      return;
    }
    context.fillStyle = 'rgba(255, 255, 255, 0.92)';
    context.beginPath();
    context.roundRect(0, 0, canvas.width, canvas.height, 64);
    context.fill();
    context.fillStyle = '#272727';
    context.font = '600 48px system-ui, "Noto Sans JP", "Hiragino Sans", sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(TEXT, canvas.width / 2, canvas.height / 2 + 2);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    this.material = new MeshBasicMaterial({ map: texture, transparent: true, opacity: 0, depthWrite: false });
    this.mesh = new Mesh(new PlaneGeometry(WIDTH, (WIDTH * canvas.height) / canvas.width), this.material);
    this.mesh.name = 'Hint';
    this.mesh.visible = false;
    this.mesh.renderOrder = 9_000;
    this.entity = this.world.createTransformEntity(this.mesh, { persistent: true });
    this.cleanupFuncs.push(() => this.entity.dispose());
    SelectorSystem.onOpen = () => this.dismiss();
    this.cleanupFuncs.push(() => {
      SelectorSystem.onOpen = null;
    });
  }

  update(delta: number): void {
    uiState.hint = this.state;
    if (this.state === 'done') return;
    // 体験の始まり（XR のセッションに入ったとき）から数える
    if (this.world.session == null) return;
    this.elapsed += delta;
    if (this.state === 'waiting' && this.elapsed >= DELAY_SECONDS) {
      placeInFront(this.mesh, this.player.head, this.head, DISTANCE, DROP);
      this.mesh.visible = true;
      this.state = 'showing';
      this.elapsed = 0;
    }
    if (this.state === 'showing') {
      this.material.opacity = Math.min(1, this.elapsed / FADE_SECONDS);
      if (this.elapsed >= SHOW_SECONDS) this.dismiss();
    }
    if (this.state === 'hiding') {
      this.material.opacity = Math.max(0, this.material.opacity - delta / FADE_SECONDS);
      if (this.material.opacity === 0) {
        this.mesh.visible = false;
        this.state = 'done';
      }
    }
  }

  private dismiss(): void {
    if (this.state === 'showing') this.state = 'hiding';
    // 案内を出す前にパネルを開いた人には、案内はもう要らない
    else if (this.state === 'waiting') this.state = 'done';
  }
}
