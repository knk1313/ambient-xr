/**
 * 通信がなくても起動できるようにする Service Worker。ビルドのときに plugin.ts が一覧を埋め込み、dist/sw.js に書く。
 *
 * - 保存したものは、場所と中身のハッシュの組で区別する。更新のときは、中身の変わったファイルだけを取る。
 *   途中で通信が切れても、取れた分は残り、次に開いたときに続きから取る
 * - 新しい版は、全部そろい、古い版のページがすべて閉じてから使う。新旧のファイルは混ざらない
 */

/** [場所（dist からの相対）, 中身の SHA-256（base64）] の一覧 */
const FILES = new Map(__PRECACHE_FILES__);

// GitHub Pages では、同じ利用者のほかのサイトと保存場所を共有するので、自分の名前のものだけを触る
const CACHE = 'ambient-xr-offline';
const ROOT = new URL('./', self.location.href);
const CONCURRENCY = 4;

const keyOf = (path, hash) => new URL(`${path}?sha256=${encodeURIComponent(hash)}`, ROOT).href;

async function save(cache, path, hash) {
  const key = keyOf(path, hash);
  if (await cache.match(key)) return;
  // 公開の途中で古い中身が返ったときは、integrity が合わずに失敗し、次に開いたときにやり直す
  const res = await fetch(new URL(path, ROOT), { cache: 'no-cache', integrity: `sha256-${hash}` });
  if (!res.ok) throw new Error(`${path} を保存できなかった（${res.status}）`);
  await cache.put(key, res);
}

async function install() {
  const cache = await caches.open(CACHE);
  const rest = [...FILES];
  const worker = async () => {
    for (let next = rest.shift(); next; next = rest.shift()) await save(cache, ...next);
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
}

async function removeOld() {
  const cache = await caches.open(CACHE);
  const current = new Set([...FILES].map(([path, hash]) => keyOf(path, hash)));
  const keys = await cache.keys();
  await Promise.all(keys.filter((req) => !current.has(req.url)).map((req) => cache.delete(req)));
}

async function respond(request, path) {
  const cache = await caches.open(CACHE);
  return (await cache.match(keyOf(path, FILES.get(path)))) ?? fetch(request);
}

self.addEventListener('install', (event) => event.waitUntil(install()));
self.addEventListener('activate', (event) => event.waitUntil(removeOld()));
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== ROOT.origin || !url.pathname.startsWith(ROOT.pathname)) return;
  // ?render-scale などの指定はページの中で読むので、どのファイルかは場所だけで決める
  const path = decodeURIComponent(url.pathname.slice(ROOT.pathname.length)) || 'index.html';
  if (FILES.has(path)) event.respondWith(respond(request, path));
});
