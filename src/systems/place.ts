import { createSystem } from '@iwsdk/core';
import type { Place } from '../environment/state.js';
import { environment } from '../runtime/environment.js';

/** 場所ごとのシーンの URL */
const SCENES: Record<Place, string> = {
  forest: `${import.meta.env.BASE_URL}scenes/forest.iwsdk.scene.json`,
  coast: `${import.meta.env.BASE_URL}scenes/coast.iwsdk.scene.json`,
};

/**
 * 選んだ場所のシーンを読み込む（Issue #9、#10）。
 *
 * 場所の切り替えは、AtmosphereSystem が霧で景色を隠し、その真ん中でこのシステムがシーンを入れ替える。
 * 最初に読み込まれるのは iwsdk.config.json の森のシーン
 */
export class PlaceSystem extends createSystem({}) {
  private loaded: Place = 'forest';
  private loading = false;

  update(): void {
    const wanted = environment.selection.place;
    if (wanted === this.loaded || this.loading) return;
    const progress = environment.placeProgress();
    // 霧が最も濃くなるまで待つ。切り替えの途中でなければ（開発中の直接の変更など）すぐに入れ替える
    if (progress != null && progress < 0.5) return;
    this.loading = true;
    this.world
      .loadLevel(SCENES[wanted])
      .then(() => {
        this.loaded = wanted;
      })
      .catch((error: unknown) => {
        console.error(`[ambient] ${wanted} のシーンを読み込めなかった`, error);
      })
      .finally(() => {
        this.loading = false;
      });
  }
}
