/**
 * 描画の設定を、ページの URL から決める。
 *
 * `?render-scale=0.9` で、XR の描く解像度の倍率を変えられる。Meta は、重いときに 0.8〜0.9 に下げると
 * 画素の計算が大きく減るとしている。くっきり感と引き換えなので、既定は 1（下げない）にする。
 * 固定フォビエイト（視野の端を粗く描く）は、three.js の既定で最大になっている
 */

export const RENDER_SCALE = { default: 1, min: 0.5, max: 1.2 } as const;

export function renderScaleFrom(search: string): number {
  const raw = Number(new URLSearchParams(search).get('render-scale'));
  if (!Number.isFinite(raw) || raw <= 0) return RENDER_SCALE.default;
  return Math.min(RENDER_SCALE.max, Math.max(RENDER_SCALE.min, raw));
}
