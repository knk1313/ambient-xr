import { World } from '@iwsdk/core';
import projectOptions from 'virtual:iwsdk-project';
import { AtmosphereSystem } from './systems/atmosphere.js';
import { CelestialSystem } from './systems/celestial.js';
import { CloudSystem } from './systems/clouds.js';
import { HintSystem } from './systems/hint.js';
import { MoveSystem } from './systems/move.js';
import { PlaceSystem } from './systems/place.js';
import { RainCatchSystem } from './systems/rain-catch.js';
import { RainSystem } from './systems/rain.js';
import { SelectorSystem } from './systems/selector.js';
import { SkyGrabSystem } from './systems/sky-grab.js';
import { SoundscapeSystem } from './systems/soundscape.js';
import { WaterSystem } from './systems/water.js';

World.create(
  document.getElementById('scene-container') as HTMLDivElement,
  projectOptions,
).then(async (world) => {
  world.registerSystem(AtmosphereSystem);
  world.registerSystem(CelestialSystem);
  world.registerSystem(CloudSystem);
  world.registerSystem(RainSystem);
  world.registerSystem(RainCatchSystem);
  world.registerSystem(PlaceSystem);
  world.registerSystem(WaterSystem);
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
  }
});
