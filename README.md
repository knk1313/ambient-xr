# ambient-xr

VR空間の中で選んだ場所・時刻・天気に合わせて、風景と音を一緒に変える体験である。Meta Questで動かし、IWSDK（Meta Immersive Web SDK）とWebXRを使ってTypeScriptで作る。自然音は、[nature-audio-gen](https://github.com/knk1313/nature-audio-gen)のモデルをブラウザーの中で動かして生成する。

計画は、GitHubの[マイルストーン](https://github.com/knk1313/ambient-xr/milestones)とIssueにある。

## 開発環境

Node.jsは`.nvmrc`の版（24）を使う。`package.json`の`engines`のとおり、22.12以上でも動く。

| 名前 | 版 |
| --- | --- |
| `@iwsdk/core` | 1.0.1 |
| Three.js | `super-three@0.181.0`（IWSDKが指定する版） |
| Vite | 7 |
| TypeScript | 5 |

IWSDKは、npmの`latest`タグがリリース候補版（1.1.0-rc.2）を指しているため、安定版の1.0.1に固定している。

## 起動する

```bash
npm install
npm run dev
```

`npm run dev`は、IWSDKのCLIが管理する開発サーバーとブラウザーを起動する。ブラウザーの中のエミュレーター（IWER）で、Quest 3をかぶった状態を再現できる。エミュレーターの操作は[IWSDKのガイド](https://iwsdk.dev/guides/02-testing-experience.html#iwer-controls)を参照。

- 開発サーバーは`https://localhost:8081/`で動く。WebXRはHTTPSでしか動かないため、ローカルの証明書を使っている
- 開発中は、視界の右下にフレームレートを表示する。72fpsを下回ると赤で表示する
- 開発サーバーの状態は`npm run dev:status`で、止めるときは`npm run dev:down`で確かめる

## 確かめる

PRを出す前に、次の3つが通ることを確かめる。CI（GitHub Actions）でも、PRとmainへのpushのたびに同じ検査をする。

```bash
npm run typecheck
npm test
npm run build
```

画面や音の振る舞いは、管理されたブラウザーで確かめる。手順は[scripts/checks/README.md](scripts/checks/README.md)にある。

## 描画の工夫

- **地面の陰り**：木・茂み・岩の足元の陰りは、ビルドの段階で焼いてKTX2に圧縮し、`public/baked/`に置く。配置を変えたら`npm run bake`で焼き直す
- **木の陰り**：葉の内側と、茂りの中の幹の陰りは、形を作るときに頂点の色へ焼く
- **LOD**：木と茂みは、頭からの距離で、細かい形と粗い形に振り分ける（`src/systems/tree-lod.ts`）
- **解像度**：URLに`?render-scale=0.9`などを付けると、XRの描く解像度を下げられる。既定は1

## 自然音のモデル

雨・風・波・川は、nature-audio-genのモデルで生成した音を鳴らす。モデル（ONNX）は`public/models/`にあり、Workerの中で[onnxruntime-web](https://onnxruntime.ai/docs/get-started/with-javascript/web.html)で動かすので、サーバーは要らない。モデルを学習し直したら、nature-audio-genで書き出し直す。

```bash
uv run python -m nature_audio_gen.export_onnx configs/serve/ambient.yaml --out ../ambient-xr/public/models
```

- 計算を減らすため、1つの音につき1本だけ生成し、点ごとに遅らせて鳴らす。本数や区切りの長さは`src/audio/config.ts`の`STREAM.browser`にある
- nature-audio-genのAPIサーバー（`uv run python -m nature_audio_gen.serve configs/serve/ambient.yaml`）から受け取ることもできる。ページのURLに`?audio-api=ws://localhost:8765`を付けるか、環境変数`VITE_NATURE_AUDIO_URL`に書く。APIからは、点の数だけ独立な音を受け取る
- `?audio-model=off`を付けると、モデルを使わず、手続きで作る仮の音で鳴らす。生成できないとき、途中で止まったときも、仮の音で鳴らす
- 開発中は、コンソールの`ambient.setSource('local')`と`ambient.setSource('model')`で、仮の音とモデルの音を切り替えられる。`ambient.audio().streams`で、音ごとの状態、ためている秒数、途切れた回数、生成の速さ（実時間の何倍か）を見られる

## PWA

Questにインストールしたアプリ（TWA）として起動したときは、すぐVR空間に入る。ブラウザーのタブでは「Enter XR」から入る。APKの作り方は、まだ決めていない（[#20](https://github.com/knk1313/ambient-xr/issues/20)）。

公開版は、一度開くとService Workerが全ファイル（44MB）を保存し、次からは通信がなくても起動できる。新しい版は、通信のあるときに裏で保存し、ページをすべて閉じて開き直すと切り替わる。

## Questの実機で開く

mainにpushすると、GitHub Actionsが[GitHub Pages](https://knk1313.github.io/ambient-xr/)に公開する（`.github/workflows/pages.yml`）。Questのブラウザーで開けば、Macがなくても動く。

開発中の変更は、QuestをUSBでMacにつなぎ、`adb reverse`でページを`localhost`に中継して確かめる。最初の1回だけ、次の準備をする。

1. `brew install android-platform-tools`で、adbを入れる
2. スマホのMeta Horizonアプリで、Questの開発者モードをオンにする
3. QuestをUSBでつなぎ、Questの中で「USBデバッグを許可」を選ぶ。`adb devices`にQuestが出ればよい

`npm run dev`を起動してから`adb reverse tcp:8081 tcp:8081`で中継を張り、Questのブラウザーで`https://localhost:8081/`を開く。証明書の警告は「詳細」から進める。ケーブルの抜き差しやQuestの再起動のあとは、中継を張り直す。APIサーバーの音を使うときは、`adb reverse tcp:8765 tcp:8765`も張る。

モデルの音が生成できているかは、Macのブラウザーの`chrome://inspect`でQuestのページのコンソールを開き、`ambient.audio().streams`で確かめる。`speed`が1を下回ると、生成が間に合わずに途切れる。

## ディレクトリの構成

```text
.
├── iwsdk.config.json             # シーン、アセット、コンポーネント、XRの機能の設定（Viteの設定より優先される）
├── CREDITS.md                    # 音と3Dモデルの出典
├── public/
│   ├── models/                   # 雨・風・波・川のモデル（nature-audio-gen から書き出した ONNX）
│   ├── baked/                    # ビルドの段階で焼いた地面の陰り（KTX2、npm run bake で作る）
│   ├── basis/                    # KTX2 を GPU の圧縮形式に変換する Basis の変換器
│   ├── input-profiles/           # 手とコントローラー
│   ├── manifest.webmanifest      # PWA のマニフェスト
│   ├── icons/                    # PWA のアイコン（scripts/generate-icons.ts で作る）
│   ├── scenes/                   # 場所ごとのシーンの構成（forest、coast）
│   └── ui/
│       └── selector.uikitml      # 場所と天気を選ぶパネル（アイコンのボタン4つ）
├── scripts/
│   ├── offline/                  # Service Workerとビルドのプラグイン
│   ├── checks/                   # 管理されたブラウザーで動作を確かめるスクリプト（README あり）
│   ├── generate-scenes.ts        # 森と海辺の木・茂み・岩の初期配置を作る
│   ├── bake-ground-ao.ts         # 地面の陰りを焼き、KTX2 に書き出す（npm run bake）
│   └── generate-icons.ts         # PWA のアイコンを作る
└── src/
    ├── index.ts                  # World.create() と、システムの登録
    ├── assets.ts                 # アセットの一覧
    ├── components.ts             # コンポーネントの一覧
    ├── environment/              # 環境の入力と、風景・自然音への変換（純粋な関数。Nodeでテストする）
    │   ├── state.ts              # 入力の型（利用者が選ぶ場所と天気、時刻、雨の強さ）
    │   ├── clock.ts              # 経過時間から、時刻と雨の強さを進める
    │   ├── config.ts             # 対応表（空の色、太陽、霧、風、音量など）
    │   ├── scene-params.ts       # 風景のパラメーターへの変換
    │   ├── soundscape-params.ts  # 自然音の音量への変換
    │   ├── blend.ts              # 切り替えのときの補間
    │   ├── ibl.ts                # 環境光の色と明るさ、作り直すかどうかの判断
    │   └── controller.ts         # 選択と経過時間を持ち、切り替えの移り変わりを作る
    ├── audio/                    # 自然音を空間に置いて鳴らす
    │   ├── config.ts             # 調整の値（音ごとの音量、音量が下がり始める距離）
    │   ├── emitters.ts           # 音ごとに、空間のどこから鳴らすか
    │   ├── source.ts             # 音の出どころの型（仮の音、録音、API の音で共通）
    │   ├── noise.ts              # 手続きで音を作る道具（ノイズ、フィルター、揺らぎ）
    │   ├── synth.ts              # 手続きで作る仮の自然音（録音やモデルの音に差し替える）
    │   ├── sample.ts             # 録音を繰り返し鳴らす音源
    │   ├── stream.ts             # モデルで生成した音を、Worker か API から少しずつ受け取る音源
    │   ├── stream-worklet.ts     # 受け取った音をためて鳴らす AudioWorklet
    │   ├── stream-buffer.ts      # 受け取った音のリングバッファーと、周波数の変換
    │   ├── backend.ts            # モデルの音を、ブラウザーの中と API のどちらで生成するか決める
    │   ├── model/                # ブラウザーの中でモデル（ONNX）を動かす Worker と、雑音・FFT・区切り方
    │   ├── voice-routing.ts      # 鳴っていない点を、重い処理（HRTF）から外す判断
    │   ├── impact.ts             # 手に当たる雨粒の短い音を、手の位置から鳴らす
    │   └── engine.ts             # 音源を PannerNode（HRTF）で空間に置く。ステレオとの切り替え
    ├── interaction/              # 手で触れる操作の計算（純粋な関数。Nodeでテストする）
    │   ├── sky-drag.ts           # 空をつかんで時刻を回す（レイの向きから進める時間）
    │   ├── move.ts               # スティックで歩く（向いている方向への移動と、歩ける範囲）
    │   ├── hand-touch.ts         # 手で水と草に触れる（波紋を出す間隔、草に触れたか）
    │   ├── pebble.ts             # 投げた石の水切り（跳ねるか沈むか）
    │   ├── breath.ts             # 呼吸に合わせる（両手の上げ下げから風の強まり）
    │   ├── lod.ts                # 木の LOD の振り分け
    │   └── rain-catch.ts         # 雨を手で受ける（手に当たる粒の数）
    ├── runtime/
    │   ├── environment.ts        # 体験の中で共有する環境のコントローラー
    │   ├── audio.ts              # 体験の中で共有する自然音のエンジン
    │   ├── place-loader.ts       # 選んだ場所のシーンを、霧に合わせて読み込む判断
    │   ├── ui-state.ts           # 操作の UI の今の状態（自動の確かめで読む）
    │   └── dev-hooks.ts          # 開発中に、コンソールから環境を変えるための関数（window.ambient）
    ├── systems/
    │   ├── atmosphere.ts         # 時刻と天気で、空・太陽と月の光・環境光・霧を変える
    │   ├── rain.ts               # 雨粒を降らせ、足元と水面に輪を出し、地面や木を濡らす
    │   ├── rain-catch.ts         # 手に落ちてくる雨粒と、はじける輪・しぶき・手に残る水滴、音、振動
    │   ├── celestial.ts          # 空に太陽と月を描く
    │   ├── clouds.ts             # 空の雲と星を描き、風で流す。木の葉の揺れも同じ風で動かす
    │   ├── move.ts               # スティックで歩く
    │   ├── hand-touch.ts         # 手で水と草に触れる
    │   ├── pebbles.ts            # 拾って投げる小石（物理、つかむ、水切り）
    │   ├── ripples.ts            # 手や石が水に触れたときの波紋
    │   ├── breath.ts             # 呼吸に合わせて風を強める
    │   ├── tree-lod.ts           # 木と茂みの LOD
    │   ├── ground-ao.ts          # 焼いた地面の陰りを読み込む
    │   ├── sky-grab.ts           # 空をつかんで時刻を回す
    │   ├── haptics.ts            # コントローラーを振動させる
    │   ├── place.ts              # 選んだ場所のシーンを読み込む
    │   ├── water.ts              # 小川と海の波を動かす
    │   ├── soundscape.ts         # 自然音の聞き手を頭に合わせ、音量を環境に合わせる
    │   ├── selector.ts           # トリガーかピンチで、場所と天気を選ぶパネルを出す
    │   ├── hint.ts               # 最初に一度だけ、操作の案内を出す
    │   ├── head.ts               # 頭の位置と向きを読む、パネルを頭の前に置く
    │   └── fps-meter.ts          # 開発中のフレームレートの表示
    ├── scene-assets/             # 手続きで作る3Dの部品（木、茂み、岩、地面、小川、砂浜、海）
    │   └── lib/                  # 部品作りの道具、地形の配置、水面の素材と波の位相
    └── lib/                      # どこからも依存しない道具（乱数、数値の補間）
```

場所は森と海辺の2つで、`public/scenes/`にシーンが1つずつある。最初は雨の海辺から始まる。場所を切り替えると、霧で景色を隠している間にシーンを入れ替える。

森と海辺の木・茂み・岩の配置は、`node scripts/generate-scenes.ts`で作り直せる。乱数のシードが固定なので、何度実行しても同じ配置になる。エディターでシーンを手で直した後に実行すると、その変更は上書きされる。

### 自然音

雨・風・波・川の音を、それぞれ空間の決まった位置から鳴らす。頭を回すと、音の聞こえる向きが変わる。音量は場所・天気で変わり、切り替えのときは景色と同じ4秒で移り変わる。音はnature-audio-genのモデルで生成する（[自然音のモデル](#自然音のモデル)）。

ブラウザーは利用者の操作がないと音を出せないため、最初のクリック、キー、XRの選択の操作で音が始まる。

### 場所と天気を選ぶ

コントローラーのトリガーか、ハンドトラッキングのピンチ（親指と人差し指をつまむ）で、目の前にパネルが出る。空に向けて押したときは、パネルは出さず、下の「空を回す」になる。森・海辺・晴れ・雨のボタンから選ぶと、パネルは消える。何も選ばなくても約5秒で消える。下の横長のボタンでVRを終える。体験の始まりに一度だけ、操作の案内が出る。

### 歩く・空を回す・手で触れる

- **歩く**：コントローラーのスティック（左右どちらでも）を倒すと歩ける。前後に倒すと今見ている方向へ進み、横に倒すと向きを変えずに横へ動く。向きは体や頭を回して変える。場所を切り替えると、立ち位置に戻る
- **空を回す**：レイを空（水平から20度より上）に向けて押したまま横に動かすと、時刻が回る。西へ動かすと進み、東へ動かすと戻る（東から西まで動かすと12時間）。太陽と月、空の色、光がついてきて、手元に時刻が出る。ちょうどの時をまたぐたびに、コントローラーが震える
- **雨を受ける**：雨の中に手を出すと、粒が手に落ちてきてはじけ、輪が広がって大小のしぶきが飛ぶ。一部は水滴になって手の上に残り、ゆっくり伝って消える。当たった瞬間に手の位置から音が鳴り、コントローラーが小さく震える。手に当たる粒の数は雨の量で変わる
- **水に触れる**：小川や海に手を入れると、波紋が広がってしぶきが飛び、「ちゃぷっ」と鳴って震える。水の中で手を動かすと波紋が続き、手を出すとしずくが落ちる
- **草や葉に触れる**：手の近くの草と葉は、手から離れる向きに押し分けられる。雨で濡れた草を速くなでると、しずくが飛ぶ
- **石を拾って投げる**：足元と水辺の小石を、グリップか手のピンチでつかめる。投げて水面に速く浅く当たると跳ね（水切り）、遅いと沈んで、しばらくすると元の場所に戻る
- **呼吸に合わせる**：両手をゆっくり持ち上げると、風が強まり、雲と葉が速く流れ、風と波の音も強まる。下ろすと静まる

### 開発中に環境を変える

ブラウザーのコンソールからも変えられる。

```js
ambient.select({ weather: 'rain' }); // 雨にする（4秒かけて移り変わる）
ambient.select({ place: 'coast' });  // 海辺にする（霧で隠して入れ替える）
ambient.setHour(18);                 // 時刻を18時にする
ambient.state();                     // 今の環境
ambient.veil();                      // 場所の切り替えで景色を隠す霧の濃さ（0〜1）
ambient.ui();                        // 操作の UI の状態（パネルが開いているか、案内の段階、空をつかんでいるか、手に当たった雨粒の数）
ambient.audio();                     // 自然音の状態（鳴っているか、空間かステレオか、左右の耳の音の大きさ）
ambient.setAudioMode('stereo');      // 自然音を空間に置かずに鳴らす（'spatial' で戻す）
ambient.solo('rain');                // 1つの音だけを鳴らす（null ですべてに戻す）
```
