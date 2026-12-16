import { type BufferGeometry, Color, IcosahedronGeometry, Mesh, Vector3 } from '@iwsdk/core';
import { makeRandom } from '../lib/random.js';
import { at, displace, jitter, mergeParts, namedMesh, type Part } from './lib/mesh-kit.js';
import { fbm3 } from './lib/noise.js';
import { bentPath, coniferTier, leafCards, leafClump, needleFringe, tube } from './lib/plant-kit.js';

const BARK = 0x5a4636;

/**
 * 遠景（LOD）のための印を付けた部品。nearOnly は近くでだけ描く細かな部品（葉の板、枝先の房、根）、
 * farGeometry は遠くで代わりに使う粗い形。近景と遠景は同じ乱数の流れで作り、形と位置がずれないようにする
 */
type LodPart = Part & { nearOnly?: boolean; farGeometry?: BufferGeometry };

/** far なら、近くでだけ描く部品を外し、粗い形に替える */
function forDistance(parts: LodPart[], far: boolean): Part[] {
  if (!far) return parts;
  return parts.filter((p) => !p.nearOnly).map((p) => (p.farGeometry ? { ...p, geometry: p.farGeometry } : p));
}
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const tmp = new Color();

/** 幹の根元。地面の起伏に埋まるよう原点より下から始め、根元を広げる */
function trunk(height: number, baseR: number, topR: number, lean: Vector3, rand: () => number): Part {
  const path: Vector3[] = [];
  const radii: number[] = [];
  const steps = 9;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const y = -0.3 + (height + 0.3) * t;
    path.push(new Vector3(lean.x * t * t + (rand() - 0.5) * 0.03, y, lean.z * t * t + (rand() - 0.5) * 0.03));
    // 根元の 0.5m ほどは、すそ広がりにする
    const flare = 1 + 0.9 * Math.exp(-Math.max(0, y) / 0.18);
    radii.push((baseR + (topR - baseR) * t) * flare);
  }
  return { geometry: tube(path, radii, 9, 2), color: BARK, detail: 'bark', uv: 'own', uvScale: 0.9, shade: 0.12, tint: barkTint };
}

/** 幹の根元から地面へ潜る根。count 本を、まわりに散らす */
function roots(count: number, reach: number, r: number, rand: () => number): Part[] {
  return Array.from({ length: count }, (_, i) => {
    const a = ((i + rand() * 0.5) / count) * Math.PI * 2;
    const from = new Vector3(0, 0.25, 0);
    const to = new Vector3(Math.cos(a) * reach, -0.2, Math.sin(a) * reach);
    const path = bentPath(from, to, 4, -0.08, rand);
    return { geometry: tube(path, [r, r * 0.8, r * 0.55, r * 0.35, r * 0.1], 6, 1), color: BARK, detail: 'bark', uv: 'own', uvScale: 0.9, tint: barkTint } as Part;
  });
}

/** 樹皮は、根元ほど苔で緑がかり、暗くする。葉の茂りの中も暗くする */
function barkTint(p: Vector3, _n: Vector3, c: Color): void {
  const moss = clamp01(1 - p.y / 0.9) * 0.45;
  c.lerp(tmp.setHex(0x3c4a2a), moss);
  c.multiplyScalar(0.75 + 0.25 * clamp01(p.y / 1.5));
  // 葉の茂りの中に入る幹と枝は、光がさえぎられて暗い（形を作るときに頂点の色へ焼く陰り）
  const inCanopy = clamp01((p.y - 1.4) / 1.4);
  c.multiplyScalar(1 - 0.45 * inCanopy * inCanopy * (3 - 2 * inCanopy));
}

/** 葉の色。内側と下側を暗く（日の当たらない奥）、外側と上側を明るく黄みに寄せる */
function foliageTint(center: Vector3, size: number, base: number, light: number, dark: number) {
  return (p: Vector3, n: Vector3, c: Color) => {
    const out = clamp01(p.clone().sub(center).length() / size);
    const up = n.y * 0.5 + 0.5;
    c.setHex(base);
    c.lerp(tmp.setHex(light), clamp01(out * up * 1.1 - 0.15));
    c.lerp(tmp.setHex(dark), clamp01(0.75 - out) * 0.7 + (1 - up) * 0.35);
    // 葉の色のむらを、大きめのまだらにする
    c.multiplyScalar(0.85 + 0.3 * fbm3(p.x * 0.8, p.y * 0.8, p.z * 0.8, 3, 9));
  };
}

/** 針葉樹。根元が原点で、高さ約5.6m。垂れた枝の段を、下ほど大きく10段重ねる */
export function createPineTree(far = false): Mesh {
  const rand = makeRandom(11);
  const parts: LodPart[] = [
    trunk(5.4, 0.17, 0.03, new Vector3(0.05, 0, -0.04), rand),
    ...roots(4, 0.55, 0.09, rand).map((r) => ({ ...r, nearOnly: true })),
  ];
  const tiers = 10;
  const crown = new Vector3(0, 3.2, 0);
  for (let i = 0; i < tiers; i += 1) {
    const t = i / (tiers - 1);
    const top = 1.55 + t * 4.0;
    const height = 0.85 - t * 0.35;
    const radius = (2.0 - t * 1.65) * (0.92 + rand() * 0.16);
    // 段の縁の枝先の房。下の大きな段ほど多く、長くする
    parts.push({
      geometry: needleFringe(top - height, radius, Math.round(10 + radius * 11), 0.22 + radius * 0.14, rand),
      nearOnly: true,
      color: 0x2c4a2b,
      detail: 'foliage',
      uv: 'box',
      uvScale: 0.55,
      radial: { center: new Vector3(0, top - 0.6, 0), amount: 0.3 },
      shade: 0.1,
      tint: foliageTint(crown, 2.4, 0x2c4a2b, 0x5a7a3c, 0x16261a),
    });
    const points = Math.max(6, Math.round(11 - t * 5));
    const rotation = rand() * Math.PI;
    parts.push({
      geometry: coniferTier({ top, height, radius, points, rotation, rand }),
      // 遠景では、枝の先の数を減らした段にする（乱数は別にし、近景の流れを変えない）
      farGeometry: far
        ? coniferTier({ top, height, radius, points: Math.max(5, Math.round(points * 0.6)), rotation, rand: makeRandom(400 + i) })
        : undefined,
      color: 0x2c4a2b,
      detail: 'foliage',
      uv: 'box',
      uvScale: 0.55,
      radial: { center: new Vector3(0, top - 0.6, 0), amount: 0.3 },
      shade: 0.1,
      tint: foliageTint(crown, 2.4, 0x2c4a2b, 0x5a7a3c, 0x16261a),
    });
  }
  // てっぺんの新芽
  parts.push({
    geometry: coniferTier({ top: 5.75, height: 0.5, radius: 0.22, points: 5, rotation: 0, rand }),
    color: 0x4a6e3a,
    detail: 'foliage',
    uv: 'box',
    uvScale: 0.55,
  });
  return namedMesh(far ? 'PineTreeFar' : 'PineTree', mergeParts(forDistance(parts, far)));
}

/** 広葉樹。根元が原点で、高さ約5.4m。幹が2.2mで太い枝に分かれ、その先に葉のかたまりが付く */
export function createBroadleafTree(far = false): Mesh {
  const rand = makeRandom(23);
  const parts: LodPart[] = [
    trunk(2.5, 0.22, 0.13, new Vector3(-0.08, 0, 0.05), rand),
    ...roots(5, 0.75, 0.12, rand).map((r) => ({ ...r, nearOnly: true })),
  ];
  const fork = new Vector3(-0.08, 2.3, 0.05);
  const crown = new Vector3(0, 3.9, 0);
  // 葉のかたまりの中心。外側の殻に大きめを、内側に小さめを置き、隙間を埋める
  const clumps: { c: Vector3; r: number }[] = [];
  const shell = 9;
  for (let i = 0; i < shell; i += 1) {
    const a = (i / shell) * Math.PI * 2 + rand() * 0.4;
    const up = i % 3 === 0 ? 0.9 : i % 3 === 1 ? 0.1 : -0.35;
    clumps.push({
      c: new Vector3(Math.cos(a) * 1.55 * (1 - Math.abs(up) * 0.35), crown.y + up * 1.1, Math.sin(a) * 1.45 * (1 - Math.abs(up) * 0.35)),
      r: 0.75 + rand() * 0.3,
    });
  }
  clumps.push({ c: new Vector3(0.1, crown.y + 1.25, -0.1), r: 0.95 }, { c: crown.clone(), r: 1.25 });
  clumps.forEach(({ c, r }, i) => {
    parts.push({
      geometry: leafClump(r, r > 0.9 ? 3 : 2, rand, 100 + i),
      // 遠景では、細かさを1段落とした葉のかたまりにする（乱数は別にし、近景の流れを変えない）
      farGeometry: far ? leafClump(r, r > 0.9 ? 2 : 1, makeRandom(300 + i), 100 + i) : undefined,
      matrix: at(c.x, c.y, c.z, 1, 0.85, 1),
      color: 0x3f6a2e,
      detail: 'foliage',
      uv: 'box',
      uvScale: 0.7,
      radial: { center: crown, amount: 0.55 },
      shade: 0.1,
      tint: foliageTint(crown, 2.3, 0x3f6a2e, 0x7a9a45, 0x1c3016),
    });
    // かたまりの表面の葉の板。大きいかたまりほど多くする
    parts.push({
      geometry: leafCards(r, Math.round(115 * r * r), 0.21, rand),
      nearOnly: true,
      matrix: at(c.x, c.y, c.z, 1, 0.85, 1),
      color: 0x3f6a2e,
      detail: 'foliage',
      uv: 'box',
      uvScale: 0.7,
      radial: { center: crown, amount: 0.55 },
      shade: 0.1,
      tint: foliageTint(crown, 2.3, 0x3f6a2e, 0x7a9a45, 0x1c3016),
    });
  });
  // 太い枝：幹の分かれ目から、外側のかたまりへ伸ばす
  for (let i = 0; i < shell; i += 2) {
    const target = clumps[i].c.clone().lerp(crown, 0.25);
    const from = fork.clone().add(new Vector3(0, rand() * 0.4, 0));
    const path = bentPath(from, target, 5, -0.25, rand, 0.12);
    parts.push({ geometry: tube(path, [0.11, 0.09, 0.075, 0.06, 0.045, 0.03], 6, 1), color: BARK, detail: 'bark', uv: 'own', uvScale: 0.9, tint: barkTint });
  }
  return namedMesh(far ? 'BroadleafTreeFar' : 'BroadleafTree', mergeParts(forDistance(parts, far)));
}

/** 低い茂み。根元が原点で、高さ約0.9m。虫の音源を置く目印にもなる */
export function createBush(far = false): Mesh {
  const rand = makeRandom(41);
  const center = new Vector3(0, 0.35, 0);
  const clumps: [number, number, number, number][] = [
    [0, 0.45, 0, 0.5],
    [0.45, 0.32, 0.2, 0.4],
    [-0.4, 0.3, -0.25, 0.38],
    [0.1, 0.3, -0.45, 0.34],
    [-0.2, 0.28, 0.42, 0.33],
    [0.25, 0.62, -0.1, 0.32],
  ];
  const parts: LodPart[] = clumps.map(([x, y, z, r], i) => ({
    geometry: leafClump(r, 2, rand, 200 + i),
    farGeometry: far ? leafClump(r, 1, makeRandom(500 + i), 200 + i) : undefined,
    matrix: at(x, y, z, 1, 0.8, 1),
    color: 0x3b6331,
    detail: 'foliage' as const,
    uv: 'box' as const,
    uvScale: 0.35,
    radial: { center, amount: 0.6 },
    tint: foliageTint(center, 0.8, 0x3b6331, 0x6d8f42, 0x1a2c15),
  }));
  // かたまりの表面の葉の板
  clumps.forEach(([x, y, z, r]) => {
    parts.push({ ...parts[0], geometry: leafCards(r, Math.round(160 * r * r), 0.09, rand), matrix: at(x, y, z, 1, 0.8, 1), nearOnly: true });
  });
  return namedMesh(far ? 'BushFar' : 'Bush', mergeParts(forDistance(parts, far)));
}

/** 岩。底が地面に少し埋まるよう、原点より 0.15m 下まである。幅約2m、高さ約1m。上を向いた面に苔が付く */
export function createRock(): Mesh {
  const rand = makeRandom(59);
  const g = new IcosahedronGeometry(1, 7);
  displace(g, 0.22, 1.1, 61);
  displace(g, 0.06, 4.5, 67);
  const pos = g.getAttribute('position');
  // 割れた面：いくつかの向きの平面で削り、角ばった面と稜線を作る
  const v = new Vector3();
  const cuts: [Vector3, number][] = [];
  for (let k = 0; k < 9; k += 1) {
    const dir = new Vector3(rand() * 2 - 1, rand() * 1.4 - 0.3, rand() * 2 - 1).normalize();
    cuts.push([dir, 0.72 + rand() * 0.2]);
  }
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i);
    for (const [dir, d] of cuts) {
      const over = v.dot(dir) - d;
      if (over > 0) v.addScaledVector(dir, -over * 0.92);
    }
    // 横に走る地層の段。高さごとに少しだけ引っ込める
    const band = Math.sin(v.y * 15 + fbm3(v.x * 2, 0, v.z * 2, 2, 89) * 4);
    v.multiplyScalar(1 - Math.max(0, band - 0.6) * 0.03);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  jitter(g, rand, 0.006);
  // 底を平らにして、地面に座らせる
  for (let i = 0; i < pos.count; i += 1) if (pos.getY(i) < -0.9) pos.setY(i, -0.9 + (pos.getY(i) + 0.9) * 0.15);
  return namedMesh(
    'Rock',
    mergeParts([
      {
        geometry: g,
        matrix: at(0, 0.45, 0, 1, 0.62, 0.85),
        color: 0x7c7a73,
        detail: 'rock',
        uv: 'box',
        uvScale: 0.9,
        shade: 0.25,
        tint: (p, n, c) => {
          const moss = clamp01((n.y - 0.55) * 3) * clamp01(fbm3(p.x * 1.5, p.y * 1.5, p.z * 1.5, 3, 71) * 2.2 - 0.6);
          c.lerp(tmp.setHex(0x55642f), moss * 0.8);
          // 地層に沿った色の筋と、鉄さびのような茶色のしみ
          const streak = fbm3(p.x * 0.8, p.y * 9, p.z * 0.8, 3, 97);
          c.multiplyScalar(0.85 + streak * 0.3);
          c.lerp(tmp.setHex(0x7a6048), clamp01(fbm3(p.x * 2.5, p.y * 2.5, p.z * 2.5, 2, 101) * 2.4 - 1.35) * 0.5);
          // 地面に近いところは土で汚れて暗い
          c.multiplyScalar(0.62 + 0.38 * clamp01((p.y + 0.1) / 0.5));
        },
      },
    ]),
  );
}

/** 拾って投げる小石の大きさ（m） */
export const PEBBLE = { radius: 0.032, flatten: 0.62 } as const;

/**
 * 拾って投げる小石。平たく丸い川原の石で、中心が原点。seed ごとに少しずつ形と色が違う。
 * 当たり判定は、この形を包む凸包にする（PebbleSystem）
 */
export function createPebble(seed: number): Mesh {
  const rand = makeRandom(seed);
  const g = new IcosahedronGeometry(1, 3);
  displace(g, 0.12, 1.6, seed + 3);
  jitter(g, rand, 0.01);
  const shade = 0.75 + rand() * 0.5;
  const mesh = namedMesh(
    'Pebble',
    mergeParts([
      {
        geometry: g,
        matrix: at(0, 0, 0, PEBBLE.radius * (1 + rand() * 0.2), PEBBLE.radius * PEBBLE.flatten, PEBBLE.radius * (0.85 + rand() * 0.2)),
        color: rand() < 0.5 ? 0x8a8a84 : 0x6f6a62,
        detail: 'rock',
        uv: 'box',
        uvScale: 0.05,
        shade: 0.2,
        tint: (p, _n, c) => {
          c.multiplyScalar(shade * (0.9 + 0.2 * fbm3(p.x * 60, p.y * 60, p.z * 60, 2, seed)));
        },
      },
    ]),
  );
  return mesh;
}
