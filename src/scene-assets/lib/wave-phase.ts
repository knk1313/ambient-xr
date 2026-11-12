/**
 * 水面の波の位相（ヘルスチェックの問題9）。
 *
 * 波は3つの正弦波を重ねて作り、それぞれの位相は「経過時間 × 速さ × 波数 × 倍率」で進む。
 * シェーダーは32ビットの小数で計算するため、経過時間が何時間にもなると精度が落ちて波がカクつく。
 * そこで位相は JavaScript（64ビット）で計算し、0〜2π に回してからシェーダーに渡す。
 * どこにも依存しない。Node でテストできるようにするため
 */

/** 3つの正弦波の、位相の進む速さの倍率。シェーダーの式（water.ts）と同じ順に並べる */
export const WAVE_PHASE_FACTORS = [1, 1.3, 0.8] as const;

const TAU = Math.PI * 2;

/** 経過時間 seconds（秒）での、3つの正弦波の位相（0 以上 2π 未満）を out に書く */
export function wavePhases(seconds: number, speed: number, wavenumber: number, out: number[]): void {
  const base = seconds * speed * wavenumber;
  for (let i = 0; i < WAVE_PHASE_FACTORS.length; i += 1) {
    const phase = (base * WAVE_PHASE_FACTORS[i]) % TAU;
    out[i] = phase < 0 ? phase + TAU : phase;
  }
}
