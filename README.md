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
iwsdk.config.json     シーン、アセット、コンポーネント、XRの機能の設定（Viteの設定より優先される）
src/index.ts          World.create() と、システムの登録
src/assets.ts         アセットの一覧
src/components.ts     コンポーネントの一覧
src/fps-meter.ts      開発中のフレームレートの表示
src/environment/      環境の入力（利用者が選ぶ場所と天気、時刻と雨の強さの進み方）と、風景・自然音のパラメーターへの変換
public/scenes/        シーンの構成（JSON）
public/ui/            VR空間のUIのパネル（UIKitML）
```

今のシーンは、IWSDKの作成ツールが置いた見本（ロボットと案内のパネル）のままである。M2で風景を作るときに置き換える。
