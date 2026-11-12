import { defineAssets } from '@iwsdk/core';
import {
  createBroadleafTree,
  createBush,
  createPineTree,
  createRock,
} from './scene-assets/forest.scene-asset.js';
import {
  createBeach,
  createForestFloor,
  createForestStream,
  createSea,
} from './scene-assets/terrain.scene-asset.js';

export default defineAssets({
  'pine-tree': createPineTree(),
  'broadleaf-tree': createBroadleafTree(),
  bush: createBush(),
  rock: createRock(),
  'forest-floor': createForestFloor(),
  'forest-stream': createForestStream(),
  beach: createBeach(),
  sea: createSea(),
});
