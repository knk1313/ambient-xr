# 出典

ambient-xr で使っている録音の出典である。どれも Freesound から、試聴用の音質（MP3）で取得した。

## 録音

使っている録音は次のとおり。

| ファイル | 元の録音 | 作者 | ライセンス | 変更したこと |
| --- | --- | --- | --- | --- |
| `public/audio/birds-forest.ogg` | [Linnunlaulu, lintuja metsässä / Birdsong in the evening in May, birds singing in the forest, sometimes a distant owl](https://freesound.org/people/YleArkisto/sounds/346001/) | YleArkisto | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | 15秒目から63秒分を切り出し、モノラルにし、音量を −24 LUFS にそろえ、最後の3秒を最初の3秒に重ねて60秒のループにし、Opus に変換した |
| `public/audio/insects-night.ogg` | [crickets.wav](https://freesound.org/people/ES335-001/sounds/440574/) | ES335-001 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 30秒目から63秒分を切り出し、モノラルにし、音量を −24 LUFS にそろえ、最後の3秒を最初の3秒に重ねて60秒のループにし、Opus に変換した |

雨・風・波・川の音は、録音を使わず、[nature-audio-gen](https://github.com/knk1313/nature-audio-gen)のモデル（`public/models/`）で生成している。モデルの学習に使った音の出典は、nature-audio-genの[CREDITS.md](https://github.com/knk1313/nature-audio-gen/blob/main/CREDITS.md)にある。モデルを使えないときは、プログラムで作る仮の音（`src/audio/synth.ts`）で鳴らす。
