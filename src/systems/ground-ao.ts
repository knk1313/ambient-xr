import { ClampToEdgeWrapping, createSystem, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, type Texture } from '@iwsdk/core';
// IWSDK は KTX2 のテクスチャを読む道具を持たないので、three.js のものを使う（three は IWSDK と同じものに解決される）
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import type { Place } from '../environment/state.js';
import { environment } from '../runtime/environment.js';
import { GROUND_AO } from '../scene-assets/lib/ground-ao.js';
import { groundAo } from '../scene-assets/lib/nature-material.js';

/** 焼いた陰りを効かせる強さ。1 で焼いたとおり */
const STRENGTH = 1;

/**
 * ビルドの段階で焼いた地面の陰り（public/baked/*-ground-ao.ktx2）を、場所に合わせて読み込み、
 * 地面と草の素材に渡す。KTX2 は、Quest の GPU が読める圧縮形式に変換して載せる（圧縮したまま GPU に置く）
 */
export class GroundAoSystem extends createSystem({}) {
  private loader!: KTX2Loader;
  private place: Place | null = null;
  private readonly cache = new Map<Place, Promise<Texture>>();

  init(): void {
    this.loader = new KTX2Loader().setTranscoderPath(`${import.meta.env.BASE_URL}basis/`).detectSupport(this.world.renderer);
    groundAo.size.value = GROUND_AO.size;
    this.cleanupFuncs.push(() => this.loader.dispose());
  }

  update(): void {
    const place = environment.selection.place;
    if (place === this.place) return;
    this.place = place;
    groundAo.strength.value = 0;
    this.load(place)
      .then((texture) => {
        if (this.place !== place) return;
        groundAo.map.value = texture;
        groundAo.strength.value = STRENGTH;
      })
      .catch((error: unknown) => console.error(`[ambient] ${place} の地面の陰りを読み込めなかった`, error));
  }

  private load(place: Place): Promise<Texture> {
    let texture = this.cache.get(place);
    if (texture == null) {
      texture = this.loader.loadAsync(`${import.meta.env.BASE_URL}baked/${place}-ground-ao.ktx2`).then((t) => {
        t.colorSpace = NoColorSpace;
        t.wrapS = t.wrapT = ClampToEdgeWrapping;
        t.magFilter = LinearFilter;
        t.minFilter = t.mipmaps && t.mipmaps.length > 1 ? LinearMipmapLinearFilter : LinearFilter;
        t.needsUpdate = true;
        return t;
      });
      this.cache.set(place, texture);
    }
    return texture;
  }
}
