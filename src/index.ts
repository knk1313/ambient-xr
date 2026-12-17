import { AssetManager, DEFAULT_PROFILES_PATH, World } from '@iwsdk/core';
import projectOptions from 'virtual:iwsdk-project';
import { bundledProfileUrl } from './runtime/input-profiles.js';
import { enableOffline } from './runtime/offline.js';
import { renderScaleFrom } from './runtime/render-options.js';
import { AtmosphereSystem } from './systems/atmosphere.js';
import { BreathSystem } from './systems/breath.js';
import { CelestialSystem } from './systems/celestial.js';
import { CloudSystem } from './systems/clouds.js';
import { GroundAoSystem } from './systems/ground-ao.js';
import { HandTouchSystem } from './systems/hand-touch.js';
import { HintSystem } from './systems/hint.js';
import { MoveSystem } from './systems/move.js';
import { PebbleSystem } from './systems/pebbles.js';
import { PlaceSystem } from './systems/place.js';
import { RainCatchSystem } from './systems/rain-catch.js';
import { RippleSystem } from './systems/ripples.js';
import { RainSystem } from './systems/rain.js';
import { SelectorSystem } from './systems/selector.js';
import { SkyGrabSystem } from './systems/sky-grab.js';
import { SoundscapeSystem } from './systems/soundscape.js';
import { TreeLodSystem } from './systems/tree-lod.js';
import { WaterSystem } from './systems/water.js';

World.create(
  document.getElementById('scene-container') as HTMLDivElement,
  projectOptions,
).then(async (world) => {
  // 手とコントローラーの形は XR に入ってから読むので、ここで差し替えれば間に合う
  AssetManager.loadingManager.setURLModifier((url) =>
    bundledProfileUrl(url, DEFAULT_PROFILES_PATH, `${import.meta.env.BASE_URL}input-profiles`),
  );
  // XR の描く解像度の倍率。セッションの始まる前にだけ変えられる（?render-scale=0.9 など）
  world.renderer.xr.setFramebufferScaleFactor(renderScaleFrom(location.search));
  world.registerSystem(AtmosphereSystem);
  world.registerSystem(CelestialSystem);
  world.registerSystem(BreathSystem);
  world.registerSystem(CloudSystem);
  world.registerSystem(RainSystem);
  world.registerSystem(HandTouchSystem);
  world.registerSystem(PebbleSystem);
  world.registerSystem(RainCatchSystem);
  world.registerSystem(RippleSystem);
  world.registerSystem(PlaceSystem);
  world.registerSystem(GroundAoSystem);
  world.registerSystem(WaterSystem);
  world.registerSystem(TreeLodSystem);
  world.registerSystem(MoveSystem);
  world.registerSystem(SkyGrabSystem);
  world.registerSystem(SelectorSystem);
  world.registerSystem(SoundscapeSystem);
  world.registerSystem(HintSystem);
  // Quest にインストールしたアプリ（TWA）として起動したときは、すぐ VR 空間に入る（Issue #20）。
  // アプリ一覧のアイコンを押したことが利用者の操作になる。getDigitalGoodsService は TWA の中にしかないため、
  // ブラウザーのタブで開いたときは今までどおり「Enter XR」のボタンから入る
  const nav = navigator as Navigator & {
    xr?: { isSessionSupported?: (mode: string) => Promise<boolean> };
  };
  if ('getDigitalGoodsService' in window && nav.xr?.isSessionSupported) {
    nav.xr
      .isSessionSupported('immersive-vr')
      .then((supported) => {
        if (supported) world.launchXR();
      })
      .catch(() => {});
  }

  // 開発中だけ使うものは、本番のビルドに含めないよう、ここで読み込む
  if (import.meta.env.DEV) {
    const { FpsMeterSystem } = await import('./systems/fps-meter.js');
    const { installDevHooks } = await import('./runtime/dev-hooks.js');
    world.registerSystem(FpsMeterSystem);
    installDevHooks();
  } else {
    void enableOffline();
  }
});
