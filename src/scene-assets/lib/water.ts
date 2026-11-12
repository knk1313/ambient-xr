import { MeshStandardMaterial } from '@iwsdk/core';

/**
 * 水面の波の時間。WaterSystem が毎フレーム進める。
 * アセットの定義は時計を持てないため、素材はこの値を読むだけにする
 */
export const waterTime = { value: 0 };

/**
 * 頂点を正弦波で上下させる水面の素材。波の高さ（m）と波長（m）、速さ（m/秒）を決める。
 * 形の頂点が細かいほど、波がなめらかに見える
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
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = waterTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWaterTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float k = 6.2831853 / ${options.wavelength.toFixed(3)};
          float t = uWaterTime * ${options.speed.toFixed(3)} * k;
          transformed.y += ${options.amplitude.toFixed(3)} * (
            sin(wp.x * k + t) * 0.6 +
            sin((wp.x * 0.7 + wp.z * 0.7) * k * 1.7 + t * 1.3) * 0.3 +
            sin(wp.z * k * 2.3 - t * 0.8) * 0.1
          );
        }`,
      );
  };
  return material;
}
