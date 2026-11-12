import { defineConfig } from 'vitest/config';

// 単体テストの設定。vite.config.ts の IWSDK のプラグイン（開発サーバーとブラウザーを管理する）は
// 読み込まず、純粋な関数だけを Node で検査する
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
