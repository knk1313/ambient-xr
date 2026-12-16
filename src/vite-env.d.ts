/// <reference types="vite/client" />
/// <reference types="@iwsdk/vite-plugin-dev/client" />

interface ImportMetaEnv {
  /** nature-audio-gen の API サーバーの場所（例：ws://localhost:8765）。あれば、ブラウザーの中で生成せず API から受け取る */
  readonly VITE_NATURE_AUDIO_URL?: string;
}
