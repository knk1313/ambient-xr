/**
 * 小石の今の位置。PebbleSystem が書き、パネルを開く操作（SelectorSystem）が読む。
 * 手で石をつまんだとき（ハンドトラッキングのピンチ）に、パネルが開かないようにするため
 */
export const pebblePositions = { data: new Float32Array(32 * 3), count: 0 };

/** (x, y, z) のこの距離（m）以内に石があるか */
export function nearPebble(x: number, y: number, z: number, within = 0.15): boolean {
  const { data, count } = pebblePositions;
  for (let i = 0; i < count; i += 1) {
    const dx = data[i * 3] - x;
    const dy = data[i * 3 + 1] - y;
    const dz = data[i * 3 + 2] - z;
    if (dx * dx + dy * dy + dz * dz < within * within) return true;
  }
  return false;
}
