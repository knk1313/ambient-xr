import { World } from '@iwsdk/core';
import projectOptions from 'virtual:iwsdk-project';
import { AtmosphereSystem } from './atmosphere.js';
import { installDevHooks } from './dev-hooks.js';
import { FpsMeterSystem } from './fps-meter.js';
import { RainSystem } from './rain.js';

World.create(
  document.getElementById('scene-container') as HTMLDivElement,
  projectOptions,
).then((world) => {
  world.registerSystem(AtmosphereSystem);
  world.registerSystem(RainSystem);
  if (import.meta.env.DEV) {
    world.registerSystem(FpsMeterSystem);
    installDevHooks();
  }
});
