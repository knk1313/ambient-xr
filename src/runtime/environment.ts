/**
 * 体験の中で1つだけ使う環境のコントローラー。風景（#8）、音（#11）、操作の UI（#12）が共有する。
 *
 * 最初は雨の海辺から始める。雨の強さのゆらぎは、起動のたびに違うシードで変える。
 */

import { EnvironmentController } from '../environment/controller.js';
import type { SceneParams } from '../environment/scene-params.js';

export const environment = new EnvironmentController(
  { place: 'coast', weather: 'rain' },
  Math.floor(Math.random() * 2 ** 31),
);

/**
 * 最後に計算した風景のパラメーター。AtmosphereSystem が一定の間隔で書き、
 * RainSystem などが毎フレーム読む。毎フレーム計算し直してオブジェクトを作らないようにするため
 */
export const latestScene: { params: SceneParams } = { params: environment.sceneParams() };
