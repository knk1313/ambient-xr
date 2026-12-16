/**
 * 地面の陰り（アンビエントオクルージョン）を、木・茂み・岩の置き場所から求める。
 *
 * ビルドの段階で scripts/bake-ground-ao.ts が使い、結果をテクスチャ（KTX2）に焼いて配る。
 * 実行時に影を描くと、影のための描画も予算に数えることになり Quest には重いので、動かない物の影は前もって焼く。
 * 木の葉の下はやわらかく暗く、幹や岩の根元は狭く濃く暗くする。
 * このファイルは何も import しない。Node からそのまま読み込めるようにするため
 */

export type Occluder = 'pine-tree' | 'broadleaf-tree' | 'bush' | 'rock';

export interface Placement {
  asset: Occluder;
  x: number;
  z: number;
  scale: number;
}

/** 焼く範囲。原点を中心に、一辺 size（m）の正方形を resolution × resolution の画素にする */
export const GROUND_AO = { size: 96, resolution: 512 } as const;

/** 物ごとの陰りの形。canopy は葉の下のやわらかい陰り、contact は根元の濃い陰り（半径 m、濃さ 0〜1） */
const SHAPES: Record<Occluder, { canopy: [number, number]; contact: [number, number] }> = {
  'broadleaf-tree': { canopy: [2.6, 0.42], contact: [0.7, 0.35] },
  'pine-tree': { canopy: [2.2, 0.38], contact: [0.6, 0.35] },
  bush: { canopy: [1.1, 0.35], contact: [0.6, 0.25] },
  rock: { canopy: [1.5, 0.2], contact: [1.15, 0.5] },
};

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 1点の明るさ（0〜1、1 が陰りなし）。陰りは掛け合わせて重ねる */
export function groundLight(x: number, z: number, placements: readonly Placement[]): number {
  let light = 1;
  for (const p of placements) {
    const { canopy, contact } = SHAPES[p.asset];
    const reach = canopy[0] * p.scale * 1.3;
    const dx = x - p.x;
    const dz = z - p.z;
    if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
    const d = Math.hypot(dx, dz);
    const soft = canopy[1] * (1 - smooth(0, canopy[0] * p.scale * 1.3, d));
    const hard = contact[1] * (1 - smooth(contact[0] * p.scale * 0.4, contact[0] * p.scale, d));
    light *= (1 - soft) * (1 - hard);
  }
  return light;
}

/** 範囲全体の明るさを、行（z）の順に並べて返す。画素の中心で求める */
export function bakeGroundLight(placements: readonly Placement[]): Float32Array {
  const { size, resolution } = GROUND_AO;
  const out = new Float32Array(resolution * resolution);
  for (let j = 0; j < resolution; j += 1) {
    const z = -size / 2 + ((j + 0.5) / resolution) * size;
    for (let i = 0; i < resolution; i += 1) {
      const x = -size / 2 + ((i + 0.5) / resolution) * size;
      out[j * resolution + i] = groundLight(x, z, placements);
    }
  }
  return out;
}
