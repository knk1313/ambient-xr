# 動作の確かめ

IWSDK の CLI が管理するブラウザー（Playwright のヘッドレスの Chromium）で、エミュレーターの XR のセッションを動かして確かめるスクリプトである。PR の前に、変えたところに合わせて使う。

## 準備

```bash
npx iwsdk dev up --open --headless --allow-browser-automation
npx iwsdk xr enter
```

## 使い方

手順は `.iwsdk/check-input.json`（Git の対象外）に JSON で書き、スクリプトを実行する。

```bash
echo '{"select":{"weather":"rain"},"wait":5000}' > .iwsdk/check-input.json
npx iwsdk browser run scripts/checks/state.mjs
```

| スクリプト | 確かめること | 手順の項目 |
| --- | --- | --- |
| `state.mjs` | 環境の状態（時刻、天気、雨の量、太陽、霧） | `select`、`hour`、`wait` |
| `ui.mjs` | 操作の UI（パネルが開いているか、案内の段階、ボタンの位置） | なし |
| `audio.mjs` | 自然音（左右の耳の音の大きさの2秒の平均、読み込めた録音、HRTF につながっている点の数） | `select`、`hour`、`mode`、`solo`、`wait` |
| `record.mjs` | 画面を連続して撮る（PR の GIF 用）。`.iwsdk/frames/` に書く | `seconds`、`selectAt`、`select` |
| `pwa.mjs` | マニフェストが読めるか | なし |

頭の向きやコントローラーは、`npx iwsdk xr set-transform`、`npx iwsdk xr look-at`、`npx iwsdk xr select` で動かす。
