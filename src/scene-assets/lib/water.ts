import { DataTexture, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, RGBAFormat, UnsignedByteType } from '@iwsdk/core';
import { tileFbm } from './noise.js';
import { WAVE_PHASE_FACTORS } from './wave-phase.js';

/** 水面の1つの素材の、波の速さ・波数と、シェーダーに渡す3つの位相 */
export interface WaterWave {
  speed: number;
  wavenumber: number;
  phases: { value: number }[];
}

/**
 * 作った水面の素材の一覧。WaterSystem が毎フレーム、経過時間から位相を計算して書く。
 * アセットの定義は時計を持てないため、素材はここに位相の入れ物を置くだけにする
 */
export const waterWaves: WaterWave[] = [];

const RIPPLE_SIZE = 128;

/**
 * さざ波のテクスチャ。RG に高さの傾き（x, z）を、B に高さを入れる。端どうしがつながり、くり返し貼れる
 */
function createRippleTexture(): DataTexture {
  const height = new Float32Array(RIPPLE_SIZE * RIPPLE_SIZE);
  for (let y = 0; y < RIPPLE_SIZE; y += 1) {
    for (let x = 0; x < RIPPLE_SIZE; x += 1) {
      height[y * RIPPLE_SIZE + x] = tileFbm(x / RIPPLE_SIZE, y / RIPPLE_SIZE, 6, 6, 4, 97);
    }
  }
  const at = (x: number, y: number) => height[((y + RIPPLE_SIZE) % RIPPLE_SIZE) * RIPPLE_SIZE + ((x + RIPPLE_SIZE) % RIPPLE_SIZE)];
  const data = new Uint8Array(RIPPLE_SIZE * RIPPLE_SIZE * 4);
  for (let y = 0; y < RIPPLE_SIZE; y += 1) {
    for (let x = 0; x < RIPPLE_SIZE; x += 1) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 8;
      const dz = (at(x, y + 1) - at(x, y - 1)) * 8;
      const i = (y * RIPPLE_SIZE + x) * 4;
      data[i] = Math.round(Math.min(1, Math.max(0, dx * 0.5 + 0.5)) * 255);
      data[i + 1] = Math.round(Math.min(1, Math.max(0, dz * 0.5 + 0.5)) * 255);
      data[i + 2] = Math.round(at(x, y) * 255);
      data[i + 3] = 255;
    }
  }
  const texture = new DataTexture(data, RIPPLE_SIZE, RIPPLE_SIZE, RGBAFormat, UnsignedByteType);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

let rippleTexture: DataTexture | null = null;
const f = (v: number) => v.toFixed(5);

/**
 * 頂点を正弦波で上下させる水面の素材。波の高さ（m）と波長（m）、速さ（m/秒）を決める。
 * 法線は波の傾きから計算し、さざ波のテクスチャで細かく揺らす。つやを高くし、空を映す。
 * shore を渡すと、その x の波打ち際に向かって水が浅く透け、泡が立つ（海は西 -X にある前提）。
 * 位相の計算は wave-phase.ts を参照
 */
export function createWaterMaterial(options: {
  color: number;
  amplitude: number;
  wavelength: number;
  speed: number;
  opacity?: number;
  shore?: { x: number };
  /** さざ波の強さ */
  ripple?: number;
  /** 表面の粗さ。小さいほど空がくっきり映る */
  roughness?: number;
  /** 空の映り込みの強さ */
  reflection?: number;
}): MeshStandardMaterial {
  rippleTexture ??= createRippleTexture();
  const ripples = rippleTexture;
  const material = new MeshStandardMaterial({
    color: options.color,
    roughness: options.roughness ?? 0.06,
    envMapIntensity: options.reflection ?? 1,
    metalness: 0,
    transparent: options.opacity != null || options.shore != null,
    opacity: options.opacity ?? 1,
  });
  const k = (Math.PI * 2) / options.wavelength;
  const a = options.amplitude;
  const wave: WaterWave = { speed: options.speed, wavenumber: k, phases: WAVE_PHASE_FACTORS.map(() => ({ value: 0 })) };
  waterWaves.push(wave);
  // さざ波の模様1枚の大きさ。波1周期で模様がちょうど m 枚ずれるようにし、位相が 2π で戻っても模様が跳ばないようにする
  const m = Math.max(1, Math.round(options.wavelength / 2.5));
  const tile = options.wavelength / m;
  const shoreX = options.shore?.x;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWavePhase0 = wave.phases[0];
    shader.uniforms.uWavePhase1 = wave.phases[1];
    shader.uniforms.uWavePhase2 = wave.phases[2];
    shader.uniforms.uRipples = { value: ripples };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uWavePhase0;
uniform float uWavePhase1;
uniform float uWavePhase2;
varying vec3 vWaterWorld;
varying vec3 vWaterNormal;`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `vec4 waterWp = modelMatrix * vec4(position, 1.0);
float waterK = ${f(k)};
float w0 = waterWp.x * waterK + uWavePhase0;
float w1 = (waterWp.x * 0.7 + waterWp.z * 0.7) * waterK * 1.7 + uWavePhase1;
float w2 = waterWp.z * waterK * 2.3 - uWavePhase2;
float waterH = ${f(a)} * (sin(w0) * 0.6 + sin(w1) * 0.3 + sin(w2) * 0.1);
float dHdx = ${f(a)} * waterK * (cos(w0) * 0.6 + cos(w1) * 0.3 * 1.7 * 0.7);
float dHdz = ${f(a)} * waterK * (cos(w1) * 0.3 * 1.7 * 0.7 - cos(w2) * 0.1 * 2.3);
vec3 objectNormal = normalize(vec3(-dHdx, 1.0, -dHdz));
vWaterNormal = objectNormal;
vWaterWorld = vec3(waterWp.x, waterH, waterWp.z);
#ifdef USE_TANGENT
vec3 objectTangent = vec3(1.0, 0.0, 0.0);
#endif`,
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += waterH;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uRipples;
uniform float uWavePhase0;
uniform float uWavePhase1;
varying vec3 vWaterWorld;
varying vec3 vWaterNormal;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
vec2 rippleUv0 = vWaterWorld.xz / ${f(tile)} - vec2(uWavePhase0 / 6.2831853 * ${m}.0, 0.0);
vec2 rippleUv1 = vWaterWorld.zx / ${f(tile * 0.43)} + vec2(uWavePhase1 / 6.2831853 * 2.0, 0.0);
vec4 ripple0 = texture2D(uRipples, rippleUv0);
vec4 ripple1 = texture2D(uRipples, rippleUv1);
vec2 rippleSlope = (ripple0.rg - 0.5) * 1.0 + (ripple1.gr - 0.5) * 0.6;
float waterFoam = 0.0;
${
  shoreX == null
    ? ''
    : `{
  // 波打ち際に向かって浅くなり、砂が透ける。岸の手前では、波の山ごとに泡が立つ
  float toShore = clamp((vWaterWorld.x - (${f(shoreX - 9)})) / 9.0, 0.0, 1.0);
  diffuseColor.a *= mix(1.0, 0.25, toShore * toShore);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.28, 0.42, 0.4), toShore * 0.6);
  float crest = smoothstep(0.2, 1.0, vWaterWorld.y / ${f(a)});
  float lace = smoothstep(0.45, 0.75, ripple0.b * 0.6 + ripple1.b * 0.4);
  float band = smoothstep(${f(shoreX - 4.5)}, ${f(shoreX - 0.3)}, vWaterWorld.x) * (1.0 - smoothstep(${f(shoreX + 0.4)}, ${f(shoreX + 1.6)}, vWaterWorld.x));
  waterFoam = clamp(band * (crest * 0.8 + 0.35) * lace * 1.6 + band * crest * 0.25, 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.94, 0.93), waterFoam);
  diffuseColor.a = mix(diffuseColor.a, 1.0, waterFoam);
}`
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.85, waterFoam);',
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  vec3 waterN = normalize(vWaterNormal + vec3(-rippleSlope.x, 0.0, -rippleSlope.y) * ${f(options.ripple ?? 0.35)});
  normal = normalize((viewMatrix * vec4(waterN, 0.0)).xyz);
}`,
      );
  };
  return material;
}
