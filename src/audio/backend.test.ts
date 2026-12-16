import { describe, expect, it } from 'vitest';
import { resolveAudioBackend } from './backend.js';

describe('モデルの音を生成する場所を決める', () => {
  it('何も指定がなければ、ブラウザーの中で生成する', () => {
    expect(resolveAudioBackend('', undefined)).toEqual({ kind: 'browser' });
    expect(resolveAudioBackend('', '')).toEqual({ kind: 'browser' });
  });

  it('API の場所があれば API から受け取る。ページの URL の指定を、環境変数より優先する', () => {
    expect(resolveAudioBackend('', 'ws://env:1')).toEqual({ kind: 'api', url: 'ws://env:1' });
    expect(resolveAudioBackend('?audio-api=ws://page:2', 'ws://env:1')).toEqual({ kind: 'api', url: 'ws://page:2' });
  });

  it('audio-model=off なら、モデルを使わない', () => {
    expect(resolveAudioBackend('?audio-model=off', 'ws://env:1')).toBeNull();
  });
});
