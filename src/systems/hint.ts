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
import { placeInFront } from './head.js';
import { SelectorSystem } from './selector.js';

const LINES = ['トリガー（つまむ）で、場所と天気を選べます', '空に向けて押したまま横に動かすと、時間が回ります'];
/** XR のセッションが始まってから案内を出すまでの秒数と、出しておく秒数 */
const DELAY_SECONDS = 3;
const SHOW_SECONDS = 10;
/** 現れるときと消えるときにかける秒数 */
const FADE_SECONDS = 0.5;
/** 頭からの距離（m）と、目の高さから下げる量（m） */
const DISTANCE = 1.2;
const DROP = 0.03;
/** Canvas の1ピクセルを何m で描くか。文字の高さ 48px が約4cm（1.2m 先で約2度）になる */
const METERS_PER_PIXEL = 0.00083;
/** 文字の大きさ、1行の高さ、文の左右の余白（px） */
const FONT = '600 48px system-ui, "Noto Sans JP", "Hiragino Sans", sans-serif';
const LINE_HEIGHT = 80;
const PADDING_Y = 24;
const PADDING_X = 64;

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
    const context = canvas.getContext('2d');
    if (context == null) {
      this.state = 'done';
      return;
    }
    // 文の幅を測ってから、左右に余白を足した大きさにする
    context.font = FONT;
    const textWidth = Math.max(...LINES.map((line) => context.measureText(line).width));
    canvas.width = Math.ceil(textWidth + PADDING_X * 2);
    canvas.height = LINE_HEIGHT * LINES.length + PADDING_Y * 2;
    context.fillStyle = 'rgba(255, 255, 255, 0.92)';
    context.beginPath();
    context.roundRect(0, 0, canvas.width, canvas.height, 48);
    context.fill();
    context.fillStyle = '#272727';
    // canvas の大きさを変えると描画の設定が戻るため、字体を設定し直す
    context.font = FONT;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    LINES.forEach((line, i) => {
      context.fillText(line, canvas.width / 2, PADDING_Y + LINE_HEIGHT * (i + 0.5) + 2);
    });
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    this.material = new MeshBasicMaterial({ map: texture, transparent: true, opacity: 0, depthWrite: false });
    this.mesh = new Mesh(
      new PlaneGeometry(canvas.width * METERS_PER_PIXEL, canvas.height * METERS_PER_PIXEL),
      this.material,
    );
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
