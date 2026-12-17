import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';

/** 体験に要らないので保存しないもの（Service Worker 自身、ソースマップ、AI 向けの説明） */
const SKIP = /(^|\/)(sw\.js|\.DS_Store)$|\.(map|md)$/;

/** ビルドの最後に dist の全ファイルの一覧を作り、service-worker.js に埋め込んで dist/sw.js に書く */
export function offlinePlugin(): Plugin {
  let outDir = '';
  let failed = false;
  return {
    name: 'ambient-xr-offline',
    apply: 'build',
    configResolved(config) {
      outDir = join(config.root, config.build.outDir);
    },
    buildEnd(error) {
      failed = error != null;
    },
    closeBundle: {
      order: 'post',
      sequential: true,
      async handler() {
        if (failed) return;
        const entries = await readdir(outDir, { recursive: true, withFileTypes: true });
        const paths = entries
          .filter((entry) => entry.isFile())
          .map((entry) => relative(outDir, join(entry.parentPath, entry.name)).split(sep).join('/'))
          .filter((path) => !SKIP.test(path))
          .sort();
        const files = await Promise.all(
          paths.map(async (path) => {
            const hash = createHash('sha256').update(await readFile(join(outDir, path)));
            return [path, hash.digest('base64')];
          }),
        );
        const template = await readFile(new URL('./service-worker.js', import.meta.url), 'utf8');
        await writeFile(join(outDir, 'sw.js'), template.replace('__PRECACHE_FILES__', () => JSON.stringify(files)));
      },
    },
  };
}
