/**
 * 音の出どころ（Issue #11）。空間に置く部分（engine.ts）は output だけを使う。
 * 手続きで作る仮の音（synth.ts）、録音（#7）、nature-audio-gen の API の音（#15）を、同じ形で差し替える
 */
export interface SoundSource {
  readonly output: AudioNode;
  stop(): void;
}
