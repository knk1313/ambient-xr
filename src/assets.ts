import { AssetType, defineAssets } from '@iwsdk/core';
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

const publicAssetUrl = (filePath: string): string =>
  `${import.meta.env.BASE_URL}${filePath.replace(/^\/+/u, '')}`;

export default defineAssets({
  // 場所と天気を選ぶパネル（Issue #12）
  'selector-panel': { url: publicAssetUrl('ui/selector.uikitml'), type: AssetType.UIKitML, name: 'Selector Panel' },
  'pine-tree': createPineTree(),
  'broadleaf-tree': createBroadleafTree(),
  bush: createBush(),
  rock: createRock(),
  'forest-floor': createForestFloor(),
  'forest-stream': createForestStream(),
  beach: createBeach(),
  sea: createSea(),
});
