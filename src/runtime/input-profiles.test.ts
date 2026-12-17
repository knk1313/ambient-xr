import { describe, expect, it } from 'vitest';
import { BUNDLED_PROFILES, bundledProfileUrl } from './input-profiles.js';

const CDN = 'https://cdn.example/profiles';
const LOCAL = './input-profiles';
// 中身は読まず、ファイルの一覧だけを使う
const FILES = Object.keys(import.meta.glob('../../public/input-profiles/*/*.glb'));

describe('手とコントローラーの形の場所', () => {
  it('同梱した機種は、手元のファイルに差し替える', () => {
    expect(bundledProfileUrl(`${CDN}/generic-hand/left.glb`, CDN, LOCAL)).toBe(`${LOCAL}/generic-hand/left.glb`);
  });

  it('同梱していない機種と、ほかのファイルはそのままにする', () => {
    for (const url of [`${CDN}/valve-index/left.glb`, `${CDN}/generic-hand/none.glb`, './models/rain.onnx']) {
      expect(bundledProfileUrl(url, CDN, LOCAL)).toBe(url);
    }
  });

  it('同梱したと書いた機種は、左右のファイルがある', () => {
    for (const id of BUNDLED_PROFILES) {
      for (const hand of ['left', 'right']) {
        expect(FILES).toContain(`../../public/input-profiles/${id}/${hand}.glb`);
      }
    }
  });
});
