# ambient-xr

VR空間の中で選んだ場所・時刻・天気に合わせて、風景と音を一緒に変える体験である。Meta Questで動かし、IWSDK（Meta Immersive Web SDK）とWebXRを使ってTypeScriptで作る。自然音は、[nature-audio-gen](https://github.com/knk1313/nature-audio-gen)のモデルをAPIサーバーにして生成する。

開発の計画は、GitHubの[マイルストーン](https://github.com/knk1313/ambient-xr/milestones)とIssueで管理している。

## 開発環境

Node.jsは`.nvmrc`の版（22.12.0）以上を使う。24でも動く。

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

## Questの実機で開く

[#2](https://github.com/knk1313/ambient-xr/issues/2)で手順を決める。

## ディレクトリの構成

主なファイルとディレクトリは次のとおり。

```text
.
├── iwsdk.config.json             # シーン、アセット、コンポーネント、XRの機能の設定（Viteの設定より優先される）
├── public/
│   ├── scenes/                   # 場所ごとのシーンの構成（forest、coast）
│   └── ui/                       # VR空間のUIのパネル（UIKitML）
├── scripts/
│   └── generate-scenes.ts        # 森と海辺の木・茂み・岩の初期配置を作る
└── src/
    ├── index.ts                  # World.create() と、システムの登録
    ├── assets.ts                 # アセットの一覧
    ├── components.ts             # コンポーネントの一覧
    ├── environment/              # 環境の入力、風景・自然音のパラメーターへの変換、切り替えの移り変わり
    ├── environment-runtime.ts    # 体験の中で共有する環境のコントローラー
    ├── atmosphere.ts             # 時刻と天気で、空・太陽と月の光・環境光・霧を変えるシステム
    ├── rain.ts                   # 雨粒を降らせるシステム
    ├── place.ts                  # 選んだ場所のシーンを読み込むシステム
    ├── water.ts                  # 小川と海の波を動かすシステム
    ├── scene-assets/             # 手続きで作る3Dの部品（木、茂み、岩、地面、小川、砂浜、海）
    │   └── lib/                  # 部品作りの道具、地形の配置、水面の素材
    ├── fps-meter.ts              # 開発中のフレームレートの表示
    └── dev-hooks.ts              # 開発中に、コンソールから環境を変えるための関数（window.ambient）
```

場所は森と海辺の2つで、`public/scenes/`にシーンが1つずつある。最初は森から始まる。場所を切り替えると、霧で景色を隠している間にシーンを入れ替える。

森と海辺の木・茂み・岩の配置は、`node scripts/generate-scenes.ts`で作り直せる。乱数のシードが固定なので、何度実行しても同じ配置になる。エディターでシーンを手で直した後に実行すると、その変更は上書きされる。

### 開発中に環境を変える

場所と天気を選ぶ操作（#12）ができるまでは、ブラウザーのコンソールから変える。

```js
ambient.select({ weather: 'rain' }); // 雨にする（4秒かけて移り変わる）
ambient.select({ place: 'coast' });  // 海辺にする（霧で隠して入れ替える）
ambient.setHour(18);                 // 時刻を18時にする
ambient.state();                     // 今の環境
```
