import { type BufferGeometry, createSystem, DynamicDrawUsage, InstancedMesh, Matrix4, Vector3 } from '@iwsdk/core';
import { staysNear } from '../interaction/lod.js';
import { uiState } from '../runtime/ui-state.js';
import { createBroadleafTree, createBush, createPineTree } from '../scene-assets/forest.scene-asset.js';

/** 振り分け直す間隔（秒）。歩く速さなら、この間に境目を大きく越えない */
const REFRESH_SECONDS = 0.3;

interface LodKind {
  /** 遠景の形。最初に使うときに作る */
  far: () => BufferGeometry;
  /** 近景と遠景の境目（m）と、行き来しないようにずらす幅（m） */
  near: number;
  margin: number;
}

const farGeometry = new Map<string, BufferGeometry>();
const lazy = (key: string, make: () => { geometry: BufferGeometry }) => () => {
  let g = farGeometry.get(key);
  if (g == null) {
    g = make().geometry;
    farGeometry.set(key, g);
  }
  return g;
};

/** シーンの繰り返し配置（パターン）の id ごとの、遠景の形と境目 */
const KINDS: Record<string, LodKind> = {
  pines: { far: lazy('pine', () => createPineTree(true)), near: 22, margin: 2 },
  'dune-pines': { far: lazy('pine', () => createPineTree(true)), near: 22, margin: 2 },
  broadleaves: { far: lazy('broadleaf', () => createBroadleafTree(true)), near: 22, margin: 2 },
  bushes: { far: lazy('bush', () => createBush(true)), near: 14, margin: 1.5 },
  'dune-bushes': { far: lazy('bush', () => createBush(true)), near: 14, margin: 1.5 },
};

/** 1つのパターンの、近景と遠景の InstancedMesh と、置き場所の控え */
interface LodGroup {
  near: InstancedMesh;
  far: InstancedMesh;
  kind: LodKind;
  /** 置き場所の行列（元の順）と、近い側かどうか */
  matrices: Float32Array;
  isNear: Uint8Array;
}

/**
 * 木と茂みの LOD。IWSDK はパターンで置いた同じ木を1つの InstancedMesh にまとめるので、
 * three.js の LOD オブジェクトは使わず（使うとまとめが外れる）、木ごとの距離で、近景（細かい形）と
 * 遠景（葉の板や枝先の房を省いた形）の2つの InstancedMesh に振り分ける。描く回数は1種類につき1回増えるだけである
 */
export class TreeLodSystem extends createSystem({}) {
  private groups: LodGroup[] = [];
  private readonly claimed = new WeakSet<InstancedMesh>();
  private since = Number.POSITIVE_INFINITY;
  private readonly head = new Vector3();
  private readonly m = new Matrix4();

  update(delta: number): void {
    this.since += delta;
    if (this.since < REFRESH_SECONDS) return;
    this.since = 0;
    this.findGroups();
    if (this.groups.length === 0) return;
    this.player.head.getWorldPosition(this.head);
    uiState.lod.near = 0;
    uiState.lod.far = 0;
    for (const g of this.groups) this.split(g);
  }

  /** 読み込まれたシーンの中から、まだ振り分けていないパターンを探す。場所を切り替えると、古いものは外す */
  private findGroups(): void {
    this.groups = this.groups.filter((g) => g.near.parent != null);
    this.world.scene.traverse((o) => {
      if (!(o instanceof InstancedMesh) || this.claimed.has(o) || o.parent == null) return;
      const id = o.name.endsWith(':instances') ? o.name.slice(0, -':instances'.length) : null;
      const kind = id != null ? KINDS[id] : undefined;
      if (kind == null) return;
      this.claimed.add(o);
      const count = o.count;
      const far = new InstancedMesh(kind.far(), o.material, count);
      far.name = `${o.name}:far`;
      far.count = 0;
      far.instanceMatrix.setUsage(DynamicDrawUsage);
      far.frustumCulled = false;
      o.instanceMatrix.setUsage(DynamicDrawUsage);
      o.frustumCulled = false;
      o.parent.add(far);
      this.groups.push({
        near: o,
        far,
        kind,
        matrices: o.instanceMatrix.array.slice(0, count * 16) as Float32Array,
        isNear: new Uint8Array(count).fill(1),
      });
    });
  }

  /** 頭からの距離で、近景と遠景に詰め直す */
  private split(g: LodGroup): void {
    const count = g.isNear.length;
    let nearCount = 0;
    let farCount = 0;
    g.near.updateWorldMatrix(true, false);
    for (let i = 0; i < count; i += 1) {
      this.m.fromArray(g.matrices, i * 16).premultiply(g.near.matrixWorld);
      const e = this.m.elements;
      const d = Math.hypot(e[12] - this.head.x, e[14] - this.head.z);
      const near = staysNear(g.isNear[i] === 1, d, g.kind.near, g.kind.margin);
      g.isNear[i] = near ? 1 : 0;
      const target = near ? g.near : g.far;
      const slot = near ? nearCount++ : farCount++;
      const dst = target.instanceMatrix.array;
      for (let k = 0; k < 16; k += 1) dst[slot * 16 + k] = g.matrices[i * 16 + k];
    }
    g.near.count = nearCount;
    g.far.count = farCount;
    uiState.lod.near += nearCount;
    uiState.lod.far += farCount;
    g.near.instanceMatrix.needsUpdate = true;
    g.far.instanceMatrix.needsUpdate = true;
  }
}
