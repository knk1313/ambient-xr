/**
 * 自然音を空間のどこから鳴らすか（Issue #11）。#7 の音の一覧の「置き方」に合わせる。
 *
 * 座標は利用者が立つ位置を原点とし、北を -Z、東を +X とする（地形の配置と同じ）。
 * 森と海辺の点を両方とも置いておき、その場所にない音（森の波、海辺の川など）は音量を 0 にする。
 * このファイルは Web Audio に依存しない。Node でテストできるようにするため
 */

import type { Sound } from '../environment/soundscape-params.js';
import { SHORE_X, streamZ } from '../scene-assets/lib/layout.js';

export type Vec3 = readonly [number, number, number];

export interface Emitter {
  sound: Sound;
  position: Vec3;
}

/** 円の上に count 個、等しい間隔で並べる。start は最初の点の角度（度、北から時計回り） */
function ring(sound: Sound, count: number, radius: number, y: number, start = 0): Emitter[] {
  return Array.from({ length: count }, (_, i) => {
    const a = ((start + (360 * i) / count) * Math.PI) / 180;
    return { sound, position: [Math.sin(a) * radius, y, -Math.cos(a) * radius] as Vec3 };
  });
}

export const EMITTERS: readonly Emitter[] = [
  // 雨：利用者の周りに4点。近くの葉や地面に当たる音
  ...ring('rain', 4, 3, 1.5, 45),
  // 風：上の方に広く2点
  ...ring('wind', 2, 12, 8, 90),
  // 波：海辺の西の波打ち際に、南北に並べる
  ...[-24, -8, 8, 24].map((z) => ({ sound: 'waves' as const, position: [SHORE_X - 2, 0, z] as Vec3 })),
  // 川：森の北の小川に沿って並べる
  ...[-18, -6, 6, 18].map((x) => ({ sound: 'stream' as const, position: [x, -0.2, streamZ(x)] as Vec3 })),
  // 鳥：木の上の高さに3点
  ...ring('birds', 3, 12, 5, 20),
  // 虫：草むらの低い位置に3点
  ...ring('insects', 3, 5, 0.3, 70),
];

/** 音ごとの点の数 */
export function emitterCount(sound: Sound): number {
  return EMITTERS.filter((e) => e.sound === sound).length;
}
