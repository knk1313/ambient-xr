// 自然音の状態を返す。左右の耳の音の大きさは2秒の平均。例：{"hour":6.5,"solo":"birds","wait":3000}
import { applySteps, readInput, sleep } from './input.mjs';

export default async function run({ frame, page, workspaceRoot }) {
  const target = frame ?? page;
  await applySteps(target, await readInput(workspaceRoot));
  let left = 0;
  let right = 0;
  const n = 20;
  for (let i = 0; i < n; i += 1) {
    const a = await target.evaluate(() => window.ambient.audio());
    left += a.left;
    right += a.right;
    await sleep(100);
  }
  const a = await target.evaluate(() => window.ambient.audio());
  const r = (v) => Math.round(v * 10000) / 10000;
  return {
    running: a.running,
    mode: a.mode,
    left: r(left / n),
    right: r(right / n),
    leftOverRight: Math.round((left / Math.max(1e-9, right)) * 100) / 100,
    activeVoices: a.activeVoices,
    recordings: a.recordings.map((u) => u.split('/').pop()),
  };
}
