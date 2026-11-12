import { World } from '@iwsdk/core';
import projectOptions from 'virtual:iwsdk-project';
import { AtmosphereSystem } from './atmosphere.js';
import { installDevHooks } from './dev-hooks.js';
import { FpsMeterSystem } from './fps-meter.js';
import { PlaceSystem } from './place.js';
import { RainSystem } from './rain.js';
import { WaterSystem } from './water.js';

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
