import {
  BackSide,
  Color,
  createSystem,
  DataTexture,
  LinearMipmapLinearFilter,
  Mesh,
  RepeatWrapping,
  RGFormat,
  ShaderMaterial,
  SphereGeometry,
  UnsignedByteType,
  Vector3,
} from '@iwsdk/core';
import { breath } from '../runtime/breath.js';
import { latestScene } from '../runtime/environment.js';
import { natureWind } from '../scene-assets/lib/nature-material.js';
import { tileFbm } from '../scene-assets/lib/noise.js';

/** 雲を描く球の半径（m）。カメラの描く範囲（200m）の内側で、景色より遠くにする */
const RADIUS = 150;
/** 晴れていても、薄い雲が少し浮かぶようにする量 */
const CLEAR_COVER = 0.28;
/** 風の強さが 1 のときに、雲が流れる速さ（模様の座標/秒） */
const DRIFT = 0.012;

/** 雲の模様のテクスチャの大きさ。くり返し貼るので、継ぎ目の出ない周期のノイズで作る */
const TEXTURE_SIZE = 256;

/**
 * 雲の模様のテクスチャを作る。R は大きなかたまり、G は細かなちぎれ。
 * 画素ごとにノイズを何度も重ねると Quest の GPU に重いので、起動時に1度だけ作って読むだけにする
 */
function createCloudTexture(): DataTexture {
  const data = new Uint8Array(TEXTURE_SIZE * TEXTURE_SIZE * 2);
  for (let y = 0; y < TEXTURE_SIZE; y += 1) {
    for (let x = 0; x < TEXTURE_SIZE; x += 1) {
      const u = x / TEXTURE_SIZE;
      const v = y / TEXTURE_SIZE;
      const i = (y * TEXTURE_SIZE + x) * 2;
      data[i] = Math.round(tileFbm(u, v, 4, 4, 5, 151) * 255);
      data[i + 1] = Math.round(tileFbm(u, v, 8, 8, 4, 157) * 255);
    }
  }
  const texture = new DataTexture(data, TEXTURE_SIZE, TEXTURE_SIZE, RGFormat, UnsignedByteType);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

const vertexShader = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  // 遠くの面に置き、景色より手前に出ないようにする
  gl_Position.z = gl_Position.w * 0.99999;
}`;

const fragmentShader = /* glsl */ `
uniform float uCover;
uniform vec2 uOffset;
uniform vec3 uLit;
uniform vec3 uShade;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uStars;
uniform float uTime;
uniform sampler2D uNoise;
varying vec3 vDir;

float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }

// 星：向きを細かい格子に分け、ごく一部の格子に1つずつ、明るさの違う星を置く。ゆっくりまたたかせる
float stars(vec3 dir) {
  vec3 p = dir * 220.0;
  vec3 cell = floor(p);
  float h = hash3(cell);
  if (h < 0.94) return 0.0;
  vec3 center = cell + 0.5 + (vec3(hash3(cell + 1.3), hash3(cell + 2.7), hash3(cell + 4.1)) - 0.5) * 0.6;
  float d = length(p - center);
  float size = 0.16 + 0.24 * hash3(cell + 7.7);
  float twinkle = 0.75 + 0.25 * sin(uTime * (1.0 + 3.0 * hash3(cell + 9.1)) + h * 50.0);
  return smoothstep(size, 0.0, d) * min(1.0, 0.35 + (h - 0.94) / 0.04) * twinkle;
}

void main() {
  if (vDir.y <= 0.0) discard;
  // 空の高いところに平らな雲の層があるとして、その層の座標に直す。地平線に近いほど遠くの雲になる
  vec2 p = vDir.xz / (vDir.y + 0.12) * 1.6 + uOffset;
  // 大きなかたまりと細かなちぎれを、違う縮尺と向きで読み、くり返しを目立たなくする
  float base = texture2D(uNoise, p * 0.25).r;
  float detail = texture2D(uNoise, mat2(0.8, -0.6, 0.6, 0.8) * p * 0.9 + 0.37).g;
  float n = base * 0.75 + detail * 0.25;
  // 雲の量が多いほど、しきい値を下げて空を埋める
  float threshold = mix(0.72, 0.2, uCover);
  float density = smoothstep(threshold, threshold + mix(0.18, 0.35, uCover), n);
  // 雲の厚いところは下が暗い。太陽の側は縁が明るくなる
  float thick = smoothstep(threshold, threshold + 0.45, n);
  vec3 color = mix(uLit, uShade, thick * (0.45 + 0.4 * uCover));
  float toward = max(0.0, dot(normalize(vDir), uSunDir));
  color += uSunColor * pow(toward, 6.0) * (1.0 - thick) * 0.6;
  // 地平線の近くは、もやに溶かす
  float horizonFade = smoothstep(0.0, 0.18, vDir.y);
  float cloud = density * horizonFade * 0.95;
  // 星は雲の奥にあり、雲の厚いところでは隠れる。地平線の近くはもやで見えない
  float star = uStars > 0.0 ? stars(normalize(vDir)) * uStars * smoothstep(0.02, 0.25, vDir.y) : 0.0;
  float alpha = max(cloud, star);
  vec3 outColor = mix(vec3(0.85, 0.9, 1.0), color, cloud / max(alpha, 1e-4));
  gl_FragColor = vec4(outColor, alpha);
}`;

/**
 * 空に雲の層と、その奥の星を描く。雲の量は風景のパラメーターの cloudCover に合わせ、雨の日は空を厚い雲で覆う。
 * 雲は風で流れ、色は空の色と太陽の光から決める（夜は暗く、夕方は染まる）。
 * 雲を描く球は利用者の頭に合わせて動かし、どこへ歩いても空の同じところに見えるようにする
 */
export class CloudSystem extends createSystem({}) {
  private mesh!: Mesh;
  private material!: ShaderMaterial;
  private readonly head = new Vector3();
  private readonly offset = { x: 0, y: 0 };

  init(): void {
    this.material = new ShaderMaterial({
      uniforms: {
        uCover: { value: 0 },
        uOffset: { value: [0, 0] },
        uLit: { value: new Color() },
        uShade: { value: new Color() },
        uSunDir: { value: new Vector3(0, 1, 0) },
        uSunColor: { value: new Color() },
        uStars: { value: 0 },
        uTime: { value: 0 },
        uNoise: { value: createCloudTexture() },
      },
      vertexShader,
      fragmentShader,
      side: BackSide,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    this.mesh = new Mesh(new SphereGeometry(RADIUS, 48, 24), this.material);
    this.mesh.name = 'Clouds';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
    const entity = this.world.createTransformEntity(this.mesh, { persistent: true });
    this.cleanupFuncs.push(() => entity.dispose());
  }

  update(delta: number): void {
    const p = latestScene.params;
    const u = this.material.uniforms;
    u.uCover.value = CLEAR_COVER + (1 - CLEAR_COVER) * p.cloudCover;
    // 風は東（+X）へ吹くので、模様は西へずらす
    this.offset.x -= (0.15 + p.wind + breath.gust) * DRIFT * delta;
    this.offset.y += 0.2 * DRIFT * delta;
    (u.uOffset.value as number[])[0] = this.offset.x;
    (u.uOffset.value as number[])[1] = this.offset.y;

    // 明るい面は空の地平線の色より少し明るく、影は天頂の色を灰色に寄せて暗くする
    const [hr, hg, hb] = p.sky.horizon;
    const [zr, zg, zb] = p.sky.zenith;
    const light = 0.35 + 0.65 * Math.min(1, p.sun.intensity + p.moon.intensity * 0.5);
    (u.uLit.value as Color).setRGB(
      Math.min(1, hr * 1.18 + 0.06 * light),
      Math.min(1, hg * 1.18 + 0.06 * light),
      Math.min(1, hb * 1.15 + 0.06 * light),
    );
    const gray = (zr + zg + zb) / 3;
    (u.uShade.value as Color).setRGB(
      (zr * 0.4 + gray * 0.6) * 0.62,
      (zg * 0.4 + gray * 0.6) * 0.62,
      (zb * 0.4 + gray * 0.6) * 0.66,
    );
    const az = (p.sun.azimuthDeg * Math.PI) / 180;
    const el = (p.sun.elevationDeg * Math.PI) / 180;
    (u.uSunDir.value as Vector3).set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    const [sr, sg, sb] = p.sun.color;
    const sun = Math.min(1, p.sun.intensity) * (1 - 0.7 * p.cloudCover);
    (u.uSunColor.value as Color).setRGB(sr * sun, sg * sun, sb * sun);

    // 星は日が沈んでから見え始め、薄明が終わるといちばん多くなる。雲が多いほど隠れる
    const night = Math.min(1, Math.max(0, (-p.sun.elevationDeg - 2) / 10));
    u.uStars.value = night * (1 - 0.85 * p.cloudCover);
    u.uTime.value += delta;
    // 木の葉の揺れも、同じ風で動かす
    natureWind.time.value += delta;
    // 呼吸に合わせて両手を上げると、風が強まる（BreathSystem）
    natureWind.strength.value = Math.min(1, p.wind + breath.gust * 0.6);

    this.player.head.getWorldPosition(this.head);
    this.mesh.position.copy(this.head);
  }
}
