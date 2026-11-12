import { describe, expect, it } from 'vitest';
import { TRANSITION_SECONDS } from '../environment/config.js';
import { EnvironmentController } from '../environment/controller.js';
import type { Place } from '../environment/state.js';
import { MAX_ATTEMPTS, PlaceLoader, RETRY_SECONDS } from './place-loader.js';

/** 読み込みを、テストの側で終わらせたり失敗させたりできる偽物 */
function fakeLoad() {
  const calls: { place: Place; resolve: () => void; reject: (e: Error) => void }[] = [];
  const load = (place: Place) =>
    new Promise<void>((resolve, reject) => {
      calls.push({ place, resolve, reject });
    });
  return { calls, load };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

/** 経過時間を進め、PlaceLoader を1回動かす（1フレーム分） */
function step(env: EnvironmentController, loader: PlaceLoader, seconds: number) {
  env.advance(seconds);
  loader.update(seconds);
}

describe('場所のシーンの読み込み', () => {
  it('霧が最も濃くなるまで読み込まず、真ん中で読み込みを始める', () => {
    const env = new EnvironmentController({ place: 'forest', weather: 'clear' }, 1);
    const { calls, load } = fakeLoad();
    const loader = new PlaceLoader('forest', env, load);
    env.select({ place: 'coast' });
    step(env, loader, TRANSITION_SECONDS / 4);
    expect(calls).toHaveLength(0);
    step(env, loader, TRANSITION_SECONDS / 4);
    expect(calls.map((c) => c.place)).toEqual(['coast']);
  });

  it('読み込みが遅いあいだは霧を止め、読み終えたら晴らす', async () => {
    const env = new EnvironmentController({ place: 'forest', weather: 'clear' }, 1);
    const { calls, load } = fakeLoad();
    const loader = new PlaceLoader('forest', env, load);
    env.select({ place: 'coast' });
    step(env, loader, TRANSITION_SECONDS / 2);
    step(env, loader, 5);
    expect(env.placeVeil()).toBeCloseTo(1);
    calls[0].resolve();
    await flush();
    expect(loader.loaded).toBe('coast');
    step(env, loader, TRANSITION_SECONDS / 2);
    expect(env.placeVeil()).toBe(0);
  });

  it('読み込めなかったら、少し待って読み直す', async () => {
    const env = new EnvironmentController({ place: 'forest', weather: 'clear' }, 1);
    const { calls, load } = fakeLoad();
    const loader = new PlaceLoader('forest', env, load);
    env.select({ place: 'coast' });
    step(env, loader, TRANSITION_SECONDS / 2);
    calls[0].reject(new Error('network'));
    await flush();
    step(env, loader, RETRY_SECONDS / 2);
    expect(calls).toHaveLength(1);
    step(env, loader, RETRY_SECONDS);
    expect(calls).toHaveLength(2);
    expect(env.placeVeil()).toBeCloseTo(1);
  });

  it(`${MAX_ATTEMPTS}回読み込めなかったら、元の場所に戻し、霧を晴らす`, async () => {
    const env = new EnvironmentController({ place: 'forest', weather: 'clear' }, 1);
    const { calls, load } = fakeLoad();
    const errors: Place[] = [];
    const loader = new PlaceLoader('forest', env, load, (place) => errors.push(place));
    env.select({ place: 'coast' });
    step(env, loader, TRANSITION_SECONDS / 2);
    for (let i = 0; i < MAX_ATTEMPTS; i += 1) {
      calls[i].reject(new Error('network'));
      await flush();
      step(env, loader, RETRY_SECONDS + 0.1);
      step(env, loader, 0);
    }
    expect(calls).toHaveLength(MAX_ATTEMPTS);
    expect(errors).toHaveLength(MAX_ATTEMPTS);
    expect(env.selection.place).toBe('forest');
    expect(loader.loaded).toBe('forest');
    step(env, loader, TRANSITION_SECONDS);
    expect(env.placeVeil()).toBe(0);
  });
});
