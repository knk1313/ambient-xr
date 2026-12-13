/**
 * 木・岩・地面で共有する素材。頂点の色に、手続きで作った細かな模様（色のむらと凹凸）を重ねる。
 *
 * 模様は 256×256 の1枚のテクスチャの4つのチャンネルに入れる。
 *   R：樹皮（縦に走る筋）、G：岩と砂（細かなざらつきとひび）、B：葉（粒の集まり）、A：地面（土と落ち葉）
 * 頂点ごとの detailMask（どのチャンネルを使うか）と detailUv（どこを貼るか）で選ぶ。
 * 1つの素材にまとめるのは、シーンでくり返し置いたときに InstancedMesh になり、描画呼び出しが増えないようにするため
 */

import {
  DataTexture,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
} from '@iwsdk/core';
import { tileCells, tileFbm } from './noise.js';

export type DetailKind = 'bark' | 'rock' | 'foliage' | 'ground';

/** チャンネルの並び。detailMask の成分の順と同じ */
export const DETAIL_CHANNEL: Record<DetailKind, number> = { bark: 0, rock: 1, foliage: 2, ground: 3 };

const SIZE = 256;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const ridge = (n: number) => 1 - Math.abs(n * 2 - 1);

/** 模様のテクスチャを作る。値の平均がおよそ 0.5 になるよう、チャンネルごとに整える */
function createDetailTexture(): DataTexture {
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const u = x / SIZE;
      const v = y / SIZE;
      // 樹皮：横に細かく縦に長い格子で、縦の溝を作る
      const furrow = ridge(tileFbm(u, v, 10, 2, 4, 11));
      const bark = 0.25 + 0.55 * furrow * furrow + 0.2 * tileFbm(u, v, 32, 8, 3, 17);
      // 岩と砂：ざらつきに、細いひびを少し刻む
      const grain = tileFbm(u, v, 8, 8, 5, 23);
      const crack = Math.max(0, ridge(tileFbm(u, v, 4, 4, 4, 29)) - 0.88) * 6;
      const rock = grain * 0.9 + 0.1 - crack * 0.25;
      // 葉：粒（セル）ごとに明るさを変え、粒の境目を暗くする
      const leaf = tileCells(u, v, 28, 31);
      const foliage = 0.2 + leaf.id * 0.55 + (1 - Math.min(1, leaf.dist * 1.4)) * 0.3 - (leaf.dist > 0.6 ? 0.15 : 0);
      // 地面：大きなむらに、落ち葉や小石の粒と、細かな草の筋を重ねる
      const litter = tileCells(u, v, 18, 37);
      const ground =
        0.15 + tileFbm(u, v, 4, 4, 4, 41) * 0.45 + (litter.dist < 0.45 ? litter.id * 0.3 : 0.1) + tileFbm(u, v, 64, 16, 2, 43) * 0.15;
      const i = (y * SIZE + x) * 4;
      data[i] = Math.round(clamp01(bark) * 255);
      data[i + 1] = Math.round(clamp01(rock) * 255);
      data[i + 2] = Math.round(clamp01(foliage) * 255);
      data[i + 3] = Math.round(clamp01(ground) * 255);
    }
  }
  const texture = new DataTexture(data, SIZE, SIZE, RGBAFormat, UnsignedByteType);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** チャンネルごとの、色のむらの強さ（0〜1）。順は R 樹皮、G 岩、B 葉、A 地面 */
const CONTRAST = [0.45, 0.35, 0.4, 0.4] as const;
/** チャンネルごとの、凹凸の強さ。画面上の模様の変化を法線の傾きにする */
const BUMP = [1.6, 1.1, 1.0, 0.8] as const;

function createNatureMaterial(): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  const detailTex = createDetailTexture();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDetailTex = { value: detailTex };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec2 detailUv;
attribute vec4 detailMask;
varying vec2 vDetailUv;
varying vec4 vDetailMask;`,
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDetailUv = detailUv;\nvDetailMask = detailMask;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uDetailTex;
varying vec2 vDetailUv;
varying vec4 vDetailMask;
const vec4 DETAIL_CONTRAST = vec4(${CONTRAST.join(', ')});
const vec4 DETAIL_BUMP = vec4(${BUMP.join(', ')});
// three.js の bumpmap と同じ式。模様の画面上の変化から法線を傾ける
vec3 detailPerturb(vec3 surfPos, vec3 surfNorm, vec2 dHdxy, float faceDir) {
  vec3 sx = normalize(dFdx(surfPos));
  vec3 sy = normalize(dFdy(surfPos));
  vec3 r1 = cross(sy, surfNorm);
  vec3 r2 = cross(surfNorm, sx);
  float det = dot(sx, r1) * faceDir;
  vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * surfNorm - grad);
}`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
float detailH = dot(texture2D(uDetailTex, vDetailUv), vDetailMask);
diffuseColor.rgb *= 1.0 + (detailH - 0.5) * 2.0 * dot(DETAIL_CONTRAST, vDetailMask);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
normal = detailPerturb(-vViewPosition, normal, vec2(dFdx(detailH), dFdy(detailH)) * dot(DETAIL_BUMP, vDetailMask), faceDirection);`,
      );
  };
  return material;
}

/** 木・岩・地面で共有する素材。モジュールごとに1つだけ作る */
export const natureMaterial = createNatureMaterial();
