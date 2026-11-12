import { ConeGeometry, CylinderGeometry, IcosahedronGeometry, Mesh } from '@iwsdk/core';
import { makeRandom } from '../lib/random.js';
import { at, jitter, mergeColored, namedMesh } from './lib/mesh-kit.js';

const BARK = 0x5b4332;

/** 針葉樹。根元が原点で、高さ約5.6m。幹1本と葉の円錐3段 */
export function createPineTree(): Mesh {
  return namedMesh(
    'PineTree',
    mergeColored(
      [
        { geometry: new CylinderGeometry(0.11, 0.18, 2, 6), color: BARK, matrix: at(0, 1, 0) },
        { geometry: new ConeGeometry(2.0, 2.6, 7), color: 0x2f5a35, matrix: at(0, 2.6, 0) },
        { geometry: new ConeGeometry(1.6, 2.2, 7), color: 0x335f38, matrix: at(0, 3.7, 0, 1, 1, 1, 0.4) },
        { geometry: new ConeGeometry(1.1, 1.9, 7), color: 0x386640, matrix: at(0, 4.7, 0, 1, 1, 1, 0.9) },
      ],
      11,
    ),
  );
}

/** 広葉樹。根元が原点で、高さ約5.4m。幹1本と、ゆがませた葉のかたまり4つ */
export function createBroadleafTree(): Mesh {
  const rand = makeRandom(23);
  const clump = (r: number) => jitter(new IcosahedronGeometry(r, 1), rand, r * 0.12);
  return namedMesh(
    'BroadleafTree',
    mergeColored(
      [
        { geometry: new CylinderGeometry(0.14, 0.24, 2.8, 6), color: BARK, matrix: at(0, 1.4, 0) },
        { geometry: clump(1.6), color: 0x4f7a3a, matrix: at(0, 3.7, 0) },
        { geometry: clump(1.2), color: 0x56823e, matrix: at(0.95, 3.2, 0.4) },
        { geometry: clump(1.1), color: 0x4a7336, matrix: at(-0.85, 3.3, -0.5) },
        { geometry: clump(1.0), color: 0x5a8842, matrix: at(0.2, 4.5, -0.3) },
      ],
      29,
    ),
  );
}

/** 低い茂み。根元が原点で、高さ約0.9m。虫の音源を置く目印にもなる */
export function createBush(): Mesh {
  const rand = makeRandom(41);
  const clump = (r: number) => jitter(new IcosahedronGeometry(r, 1), rand, r * 0.15);
  return namedMesh(
    'Bush',
    mergeColored(
      [
        { geometry: clump(0.6), color: 0x3f6b35, matrix: at(0, 0.4, 0, 1, 0.8, 1) },
        { geometry: clump(0.45), color: 0x46753a, matrix: at(0.5, 0.3, 0.2, 1, 0.8, 1) },
        { geometry: clump(0.4), color: 0x3a6331, matrix: at(-0.4, 0.28, -0.25, 1, 0.8, 1) },
      ],
      43,
    ),
  );
}

/** 岩。底が地面に少し埋まるよう、原点より 0.15m 下まである。幅約2m、高さ約1m */
export function createRock(): Mesh {
  const rand = makeRandom(59);
  return namedMesh(
    'Rock',
    mergeColored(
      [{ geometry: jitter(new IcosahedronGeometry(1, 1), rand, 0.2), color: 0x7d7b74, matrix: at(0, 0.45, 0, 1, 0.6, 0.85), shade: 0.12 }],
      61,
    ),
  );
}
