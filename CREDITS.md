# 出典

ambient-xr で使っている音の出典である。

## 自然音

雨・風・波・川の音は、録音を使わず、[nature-audio-gen](https://github.com/knk1313/nature-audio-gen)のモデル（`public/models/`）で生成している。モデルの学習に使った音の出典は、nature-audio-genの[CREDITS.md](https://github.com/knk1313/nature-audio-gen/blob/main/CREDITS.md)にある。モデルを使えないときは、プログラムで作る仮の音（`src/audio/synth.ts`）で鳴らす。
