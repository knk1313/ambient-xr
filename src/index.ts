import { World } from '@iwsdk/core';
import projectOptions from 'virtual:iwsdk-project';
import { installDevHooks } from './runtime/dev-hooks.js';
import { AtmosphereSystem } from './systems/atmosphere.js';
import { FpsMeterSystem } from './systems/fps-meter.js';
import { PlaceSystem } from './systems/place.js';
import { RainSystem } from './systems/rain.js';
import { WaterSystem } from './systems/water.js';

World.create(
  document.getElementById('scene-container') as HTMLDivElement,
  projectOptions,
).then((world) => {
  world.registerSystem(AtmosphereSystem);
  world.registerSystem(RainSystem);
  world.registerSystem(PlaceSystem);
  world.registerSystem(WaterSystem);
  if (import.meta.env.DEV) {
    world.registerSystem(FpsMeterSystem);
    installDevHooks();
  }
});
