/**
 * 手とコントローラーの形を、CDN ではなく `public/input-profiles/` から読む。
 *
 * IWSDK は、形の場所を jsdelivr に決め打ちしていて、設定では変えられない。通信がなくても手が見えるよう、
 * 読み込む直前に URL を差し替える。置いていない機種は、今までどおり CDN から読む
 */

/** `public/input-profiles/` に置いた機種（手と、Quest 2・3・3S・Pro のコントローラー） */
export const BUNDLED_PROFILES = [
  'generic-hand',
  'meta-quest-touch-plus',
  'meta-quest-touch-plus-v2',
  'meta-quest-touch-pro',
  'oculus-touch-v3',
] as const;

export function bundledProfileUrl(url: string, cdnPath: string, localPath: string): string {
  const prefix = `${cdnPath}/`;
  if (!url.startsWith(prefix)) return url;
  const rest = url.slice(prefix.length);
  const bundled = BUNDLED_PROFILES.some((id) => rest === `${id}/left.glb` || rest === `${id}/right.glb`);
  return bundled ? `${localPath}/${rest}` : url;
}
