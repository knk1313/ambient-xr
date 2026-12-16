import { createSystem } from '@iwsdk/core';
import type { Place } from '../environment/state.js';
import { environment } from '../runtime/environment.js';
import { PlaceLoader } from '../runtime/place-loader.js';

/** 場所ごとのシーンの URL */
const SCENES: Record<Place, string> = {
  forest: `${import.meta.env.BASE_URL}scenes/forest.iwsdk.scene.json`,
  coast: `${import.meta.env.BASE_URL}scenes/coast.iwsdk.scene.json`,
};

/**
 * 選んだ場所のシーンを読み込む（Issue #9、#10）。
 *
 * いつ読み込むか、失敗したらどうするかは PlaceLoader が決める。最初に読み込まれるのは
 * iwsdk.config.json のシーンで、environment の最初の場所（海辺）とそろえておく
 */
export class PlaceSystem extends createSystem({}) {
  private loader!: PlaceLoader;

  init(): void {
    this.loader = new PlaceLoader(
      environment.selection.place,
      environment,
      (place) => this.world.loadLevel(SCENES[place]),
      (place, error) => console.error(`[ambient] ${place} のシーンを読み込めなかった`, error),
    );
  }

  update(delta: number): void {
    this.loader.update(delta);
  }
}
