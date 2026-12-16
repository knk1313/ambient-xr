/**
 * nature-audio-gen の API の場所を決める（Issue #15）。
 *
 * ページの URL の `?audio-api=` が最優先で、`off` なら API を使わない。
 * 次に環境変数 VITE_NATURE_AUDIO_URL、どちらもなければ既定の場所を使う
 */

export function resolveAudioApi(search: string, envUrl: string | undefined, fallback: string): string | null {
  const param = new URLSearchParams(search).get('audio-api');
  const url = param ?? (envUrl != null && envUrl !== '' ? envUrl : fallback);
  return url === 'off' ? null : url;
}
