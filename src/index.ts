import { World } from '@iwsdk/core';
import projectOptions from 'virtual:iwsdk-project';
import { AtmosphereSystem } from './systems/atmosphere.js';
import { HintSystem } from './systems/hint.js';
import { PlaceSystem } from './systems/place.js';
import { RainSystem } from './systems/rain.js';
import { SelectorSystem } from './systems/selector.js';
import { SoundscapeSystem } from './systems/soundscape.js';
import { WaterSystem } from './systems/water.js';

World.create(
  document.getElementById('scene-container') as HTMLDivElement,
  projectOptions,
).then(async (world) => {
  world.registerSystem(AtmosphereSystem);
  world.registerSystem(RainSystem);
  world.registerSystem(PlaceSystem);
  world.registerSystem(WaterSystem);
  world.registerSystem(SelectorSystem);
  world.registerSystem(SoundscapeSystem);
  world.registerSystem(HintSystem);
  // 開発中だけ使うものは、本番のビルドに含めないよう、ここで読み込む
  if (import.meta.env.DEV) {
    const { FpsMeterSystem } = await import('./systems/fps-meter.js');
    const { installDevHooks } = await import('./runtime/dev-hooks.js');
    world.registerSystem(FpsMeterSystem);
    installDevHooks();
  }
});
