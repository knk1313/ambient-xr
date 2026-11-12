import {
  CanvasTexture,
  createSystem,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from '@iwsdk/core';

/** 表示を書き換える間隔（秒）。毎フレーム書き換えると、それ自体が負荷になる */
const REFRESH_SECONDS = 0.5;
/** これを下回ったら赤で表示する。Questで保ちたい最低のフレームレート */
const TARGET_FPS = 72;

/**
 * 開発中だけ、視界の右下にフレームレートを表示する（Issue #1）。
 *
 * 頭の動きに付いてくるよう、プレイヤーの頭のエンティティの子に置く。
 * XRのセッションの中では HTML を重ねられないため、Canvas に描いた文字をテクスチャにして貼る。
 */
export class FpsMeterSystem extends createSystem({}) {
  private canvas!: HTMLCanvasElement;
  private context!: CanvasRenderingContext2D;
  private texture!: CanvasTexture;
  private frames = 0;
  private elapsed = 0;

  init(): void {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 256;
    this.canvas.height = 96;
    const context = this.canvas.getContext('2d');
    if (context == null) {
      return;
    }
    this.context = context;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;

    const material = new MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new Mesh(new PlaneGeometry(0.08, 0.03), material);
    // 頭から 0.5m 前の、視界の右下に置く。ほかの物体に隠れないよう最後に描く
    mesh.position.set(0.09, -0.07, -0.5);
    mesh.renderOrder = 10_000;

    const entity = this.world.createTransformEntity(mesh, {
      parent: this.world.playerHeadEntity,
      persistent: true,
    });
    this.cleanupFuncs.push(() => entity.dispose());
    this.draw(0);
  }

  update(delta: number): void {
    if (this.context == null) {
      return;
    }
    this.frames += 1;
    this.elapsed += delta;
    if (this.elapsed < REFRESH_SECONDS) {
      return;
    }
    this.draw(this.frames / this.elapsed);
    this.frames = 0;
    this.elapsed = 0;
  }

  private draw(fps: number): void {
    const { context, canvas } = this;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = 'rgba(0, 0, 0, 0.6)';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = fps >= TARGET_FPS || fps === 0 ? '#7CFC9A' : '#FF6B6B';
    context.font = 'bold 56px system-ui, sans-serif';
    context.textBaseline = 'middle';
    context.fillText(`${Math.round(fps)} fps`, 20, canvas.height / 2);
    this.texture.needsUpdate = true;
  }
}
