import { describe, expect, it } from 'vitest';
import { resolveAudioApi } from './api-url.js';

describe('API の場所を決める', () => {
  const fallback = 'ws://localhost:8765';

  it('何も指定がなければ、既定の場所を使う', () => {
    expect(resolveAudioApi('', undefined, fallback)).toBe(fallback);
    expect(resolveAudioApi('', '', fallback)).toBe(fallback);
  });

  it('環境変数より、ページの URL の指定を優先する', () => {
    expect(resolveAudioApi('', 'ws://env:1', fallback)).toBe('ws://env:1');
    expect(resolveAudioApi('?audio-api=ws://page:2', 'ws://env:1', fallback)).toBe('ws://page:2');
  });

  it('off なら API を使わない', () => {
    expect(resolveAudioApi('?audio-api=off', undefined, fallback)).toBeNull();
    expect(resolveAudioApi('', 'off', fallback)).toBeNull();
  });
});
