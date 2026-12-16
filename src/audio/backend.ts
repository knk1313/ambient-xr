/**
 * 雨・風・波・川のモデルの音を、どこで生成するかを決める。
 *
 * 既定では、ブラウザーの中（Worker）でモデルを動かす。サーバーが要らないので、Quest だけで動く。
 * ページの URL の `?audio-api=ws://...` か環境変数 VITE_NATURE_AUDIO_URL があれば、
 * nature-audio-gen の API サーバーから受け取る。`?audio-model=off` なら、モデルを使わず仮の音で鳴らす
 */

export type AudioBackend = { kind: 'browser' } | { kind: 'api'; url: string };

export function resolveAudioBackend(search: string, envUrl: string | undefined): AudioBackend | null {
  const params = new URLSearchParams(search);
  if (params.get('audio-model') === 'off') return null;
  const url = params.get('audio-api') ?? (envUrl != null && envUrl !== '' ? envUrl : null);
  return url != null ? { kind: 'api', url } : { kind: 'browser' };
}
