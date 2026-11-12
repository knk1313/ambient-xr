import { MeshStandardMaterial } from '@iwsdk/core';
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

/**
 * 頂点を正弦波で上下させる水面の素材。波の高さ（m）と波長（m）、速さ（m/秒）を決める。
 * 形の頂点が細かいほど、波がなめらかに見える。位相の計算は wave-phase.ts を参照
 */
export function createWaterMaterial(options: {
  color: number;
  amplitude: number;
  wavelength: number;
  speed: number;
  opacity?: number;
}): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    color: options.color,
    roughness: 0.25,
    metalness: 0.1,
    transparent: options.opacity != null,
    opacity: options.opacity ?? 1,
    flatShading: true,
  });
  const wavenumber = (Math.PI * 2) / options.wavelength;
  const wave: WaterWave = {
    speed: options.speed,
    wavenumber,
    phases: WAVE_PHASE_FACTORS.map(() => ({ value: 0 })),
  };
  waterWaves.push(wave);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWavePhase0 = wave.phases[0];
    shader.uniforms.uWavePhase1 = wave.phases[1];
    shader.uniforms.uWavePhase2 = wave.phases[2];
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uWavePhase0;\nuniform float uWavePhase1;\nuniform float uWavePhase2;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float k = ${wavenumber.toFixed(5)};
          transformed.y += ${options.amplitude.toFixed(3)} * (
            sin(wp.x * k + uWavePhase0) * 0.6 +
            sin((wp.x * 0.7 + wp.z * 0.7) * k * 1.7 + uWavePhase1) * 0.3 +
            sin(wp.z * k * 2.3 - uWavePhase2) * 0.1
          );
        }`,
      );
  };
  return material;
}
