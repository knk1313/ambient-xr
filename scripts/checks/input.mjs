// 確かめのスクリプトに共通の道具。手順の JSON を読み、アプリのフレームを返す
import { readFile } from 'node:fs/promises';

export async function readInput(workspaceRoot) {
  try {
    return JSON.parse(await readFile(`${workspaceRoot}/.iwsdk/check-input.json`, 'utf8'));
  } catch {
    return {};
  }
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** 手順の select、hour、mode、solo を、開発用の関数（window.ambient）で反映する */
export async function applySteps(target, input) {
  await target.evaluate((s) => {
    const a = window.ambient;
    a.startAudio();
    if (s.select) a.select(s.select);
    if (s.hour != null) a.setHour(s.hour);
    if (s.mode) a.setAudioMode(s.mode);
    if ('solo' in s) a.solo(s.solo);
  }, input);
  if (input.wait) await sleep(input.wait);
}
