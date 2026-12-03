import {
  AdditiveBlending,
  CanvasTexture,
  createSystem,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
} from '@iwsdk/core';
import { hourAt } from '../environment/clock.js';
import { writeSunDirection } from '../environment/scene-params.js';
import { environment, latestScene } from '../runtime/environment.js';

/** 太陽と月を置く距離（m）。カメラの far（200m）より手前にする。空のドームは深度を書かないので、その手前に描かれる */
const DISTANCE = 150;
/** 見かけの大きさ（直径、m）。150m 先で、太陽は光の輪を含めて約5度、月は約2.5度 */
const SUN_SIZE = 13;
const MOON_SIZE = 6.5;
/** 地平線のこの角度（度）下から上までの間で、だんだん現れる */
const HORIZON_FADE_DEG = 3;

/** 中心が明るく、外へぼける円の絵を作る */
function glowTexture(core: number): CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (context) {
    const g = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(core, 'rgba(255,255,255,1)');
    g.addColorStop(core + 0.04, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = g;
    context.fillRect(0, 0, size, size);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/**
 * 空に太陽と月の円盤を描く。今までは光の向きだけで、空に太陽が見えなかった。
 * 空をつかんで時刻を回したとき（SkyGrabSystem）に、太陽や月が手の動きについてくるのが見えるようにする
 */
export class CelestialSystem extends createSystem({}) {
  private sun!: Sprite;
  private moon!: Sprite;
  private readonly head = new Vector3();
  private readonly direction = new Float32Array(3);

  init(): void {
    this.sun = this.createDisc('Sun', SUN_SIZE, 0.18);
    this.moon = this.createDisc('Moon', MOON_SIZE, 0.32);
  }

  private createDisc(name: string, size: number, core: number): Sprite {
    const material = new SpriteMaterial({
      map: glowTexture(core),
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const sprite = new Sprite(material);
    sprite.name = name;
    sprite.scale.setScalar(size);
    sprite.frustumCulled = false;
    const entity = this.world.createTransformEntity(sprite, { persistent: true });
    this.cleanupFuncs.push(() => entity.dispose());
    return sprite;
  }

  update(): void {
    this.player.head.getWorldPosition(this.head);
    const hour = hourAt(environment.elapsedSeconds);
    const { cloudCover, sun, moon } = latestScene.params;
    // 雲が多いほど薄くし、場所の切り替えの霧の間は隠す
    const visibility = (1 - 0.85 * cloudCover) * (1 - environment.placeVeil());
    this.place(this.sun, hour, visibility, sun.color);
    this.place(this.moon, hour + 12, visibility * 0.8, moon.color);
  }

  private place(sprite: Sprite, hour: number, visibility: number, color: readonly [number, number, number]): void {
    const d = this.direction;
    writeSunDirection(hour, d);
    const elevationDeg = (Math.asin(d[1]) * 180) / Math.PI;
    const horizon = Math.min(1, Math.max(0, (elevationDeg + HORIZON_FADE_DEG) / (HORIZON_FADE_DEG * 2)));
    const opacity = horizon * visibility;
    sprite.visible = opacity > 0.01;
    if (!sprite.visible) return;
    sprite.position.set(
      this.head.x + d[0] * DISTANCE,
      this.head.y + d[1] * DISTANCE,
      this.head.z + d[2] * DISTANCE,
    );
    const material = sprite.material as SpriteMaterial;
    material.opacity = opacity;
    material.color.setRGB(color[0], color[1], color[2]);
  }
}
