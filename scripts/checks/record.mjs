// 画面を連続して撮り、.iwsdk/frames/ に書く（PR の GIF 用）。
// 例：{"seconds":7.5,"selectAt":1.2,"select":{"place":"coast"}}
import { mkdir, rm } from 'node:fs/promises';
import { readInput } from './input.mjs';

export default async function run({ frame, page, workspaceRoot }) {
  const input = await readInput(workspaceRoot);
  const seconds = input.seconds ?? 7.5;
  const dir = `${workspaceRoot}/.iwsdk/frames`;
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const target = frame ?? page;
  const start = Date.now();
  let selected = input.select == null;
  let count = 0;
  while (Date.now() - start < seconds * 1000) {
    if (!selected && Date.now() - start > (input.selectAt ?? 0) * 1000) {
      await target.evaluate((s) => window.ambient.select(s), input.select);
      selected = true;
    }
    await page.screenshot({ path: `${dir}/f${String(count).padStart(3, '0')}.png` });
    count += 1;
  }
  return { count, seconds: (Date.now() - start) / 1000 };
}
