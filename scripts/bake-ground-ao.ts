/**
 * 森と海辺の地面の陰り（木・茂み・岩の足元の影）を、ビルドの段階で焼き、KTX2 のテクスチャに書き出す。
 *
 * 実行：npm run bake（シーンの配置を変えたら実行し直し、public/baked/ をコミットする）
 *
 * 陰りの形は src/scene-assets/lib/ground-ao.ts にある。テクスチャは Basis Universal の ETC1S で圧縮し、
 * 実行時に Quest の GPU が読める圧縮形式へ変換する（KTX2Loader）。圧縮したまま GPU に載るので、メモリも帯域も小さい
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { encodeToKTX2 } from 'ktx2-encoder';
import { bakeGroundLight, GROUND_AO, type Occluder, type Placement } from '../src/scene-assets/lib/ground-ao.ts';

const OCCLUDERS = new Set<string>(['pine-tree', 'broadleaf-tree', 'bush', 'rock']);

interface SceneJson {
  resources?: { prefabs?: { id: string; root: { content?: { asset?: string } } }[] };
  nodes: { content?: { type?: string; prefab?: string; distribution?: { transforms?: { position: number[]; scale?: number }[] } } }[];
}

/** シーンの繰り返し配置（パターン）から、陰りを落とす物の置き場所を集める */
function placementsOf(scenePath: string): Placement[] {
  const scene = JSON.parse(readFileSync(scenePath, 'utf8')) as SceneJson;
  const assetOf = new Map((scene.resources?.prefabs ?? []).map((p) => [p.id, p.root.content?.asset ?? '']));
  const out: Placement[] = [];
  for (const node of scene.nodes) {
    const c = node.content;
    if (c?.type !== 'pattern' || c.prefab == null) continue;
    const asset = assetOf.get(c.prefab) ?? '';
    if (!OCCLUDERS.has(asset)) continue;
    for (const t of c.distribution?.transforms ?? []) {
      out.push({ asset: asset as Occluder, x: t.position[0], z: t.position[2], scale: t.scale ?? 1 });
    }
  }
  return out;
}

for (const place of ['forest', 'coast']) {
  const placements = placementsOf(`public/scenes/${place}.iwsdk.scene.json`);
  const light = bakeGroundLight(placements);
  const { resolution } = GROUND_AO;
  const rgba = new Uint8Array(resolution * resolution * 4);
  for (let i = 0; i < light.length; i += 1) {
    const v = Math.round(light[i] * 255);
    rgba.set([v, v, v, 255], i * 4);
  }
  const ktx2 = await encodeToKTX2(new Uint8Array([0]), {
    imageDecoder: async () => ({ width: resolution, height: resolution, data: rgba }),
    isUASTC: false,
    qualityLevel: 255,
    generateMipmap: true,
    isPerceptual: false,
  });
  writeFileSync(`public/baked/${place}-ground-ao.ktx2`, ktx2);
  console.log(`${place}：${placements.length}個の陰りを焼いた（${(ktx2.length / 1024).toFixed(0)}KB）`);
}
