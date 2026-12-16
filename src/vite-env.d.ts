/// <reference types="vite/client" />
/// <reference types="@iwsdk/vite-plugin-dev/client" />

interface ImportMetaEnv {
  /** nature-audio-gen の API の WebSocket の場所（例：ws://localhost:8765）。off なら API を使わない */
  readonly VITE_NATURE_AUDIO_URL?: string;
}
