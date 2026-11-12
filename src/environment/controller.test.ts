import { describe, expect, it } from 'vitest';
import { easeInOut } from './blend.js';
import { TRANSITION_SECONDS } from './config.js';
import { EnvironmentController } from './controller.js';

const make = () => new EnvironmentController({ place: 'forest', weather: 'clear' }, 1);

describe('環境の移り変わり', () => {
  it('始めは森の晴れの12時で、移り変わりの途中ではない', () => {
    const c = make();
    expect(c.state()).toMatchObject({ place: 'forest', weather: 'clear', hour: 12 });
    expect(c.transitioning).toBe(false);
  });

  it('経過時間で時刻が進む', () => {
    const c = make();
    c.advance(90);
    expect(c.state().hour).toBe(13.5);
  });

  it('雨に切り替えると、雨の量が 0 から4秒かけて増える', () => {
    const c = make();
    c.select({ weather: 'rain' });
    expect(c.transitioning).toBe(true);
    expect(c.sceneParams().precipitation.amount).toBe(0);
    c.advance(TRANSITION_SECONDS / 2);
    const half = c.sceneParams().precipitation.amount;
    const target = c.state().intensity;
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(target);
    c.advance(TRANSITION_SECONDS / 2);
    expect(c.transitioning).toBe(false);
    expect(c.sceneParams().precipitation.amount).toBe(c.state().intensity);
  });

  it('雨の音も同じ4秒でフェードインする', () => {
    const c = make();
    c.select({ weather: 'rain' });
    expect(c.soundscapeParams().rain).toBe(0);
    c.advance(TRANSITION_SECONDS);
    expect(c.soundscapeParams().rain).toBeGreaterThan(0);
  });

  it('移り変わりの途中で切り替えても、値が飛ばない', () => {
    const c = make();
    c.select({ weather: 'rain' });
    c.advance(TRANSITION_SECONDS / 2);
    const before = c.sceneParams().precipitation.amount;
    c.select({ weather: 'clear' });
    expect(c.sceneParams().precipitation.amount).toBeCloseTo(before);
  });

  it('同じ選択を選び直しても、移り変わりは始まらない', () => {
    const c = make();
    c.select({ place: 'forest' });
    expect(c.transitioning).toBe(false);
  });

  it('場所を切り替えると、波の音が海辺に向けて増える', () => {
    const c = make();
    c.select({ place: 'coast' });
    expect(c.soundscapeParams().waves).toBe(0);
    c.advance(TRANSITION_SECONDS);
    expect(c.soundscapeParams().waves).toBeGreaterThan(0.5);
  });

  it('場所を切り替えると、霧が真ん中で最も濃くなり、4秒で晴れる', () => {
    const c = make();
    expect(c.placeProgress()).toBeNull();
    c.select({ place: 'coast' });
    expect(c.placeVeil()).toBe(0);
    c.advance(TRANSITION_SECONDS / 2);
    expect(c.placeProgress()).toBeCloseTo(0.5);
    expect(c.placeVeil()).toBeCloseTo(1);
    c.advance(TRANSITION_SECONDS / 2);
    expect(c.placeProgress()).toBeNull();
    expect(c.placeVeil()).toBe(0);
  });

  it('天気だけを切り替えたときは、霧で隠さない', () => {
    const c = make();
    c.select({ weather: 'rain' });
    c.advance(TRANSITION_SECONDS / 2);
    expect(c.placeVeil()).toBe(0);
  });

  it('シーンを読み込んでいる間は、霧を最も濃いまま止め、読み終えたら晴らす', () => {
    const c = make();
    c.select({ place: 'coast' });
    c.advance(TRANSITION_SECONDS / 2);
    c.holdPlaceChange(true);
    c.advance(10);
    expect(c.placeVeil()).toBeCloseTo(1);
    c.holdPlaceChange(false);
    c.advance(TRANSITION_SECONDS / 2);
    expect(c.placeVeil()).toBe(0);
  });

  it('場所の切り替えをやめると、元の場所に戻り、霧は晴れていく', () => {
    const c = make();
    c.select({ place: 'coast' });
    c.advance(TRANSITION_SECONDS / 2);
    c.holdPlaceChange(true);
    c.advance(3);
    c.cancelPlaceChange('forest');
    expect(c.selection.place).toBe('forest');
    expect(c.placeVeil()).toBeCloseTo(1);
    c.advance(TRANSITION_SECONDS / 4);
    expect(c.placeVeil()).toBeLessThan(1);
    c.advance(TRANSITION_SECONDS / 4);
    expect(c.placeVeil()).toBe(0);
  });

  it('場所の切り替えをやめても、音は今の値から移り、飛ばない', () => {
    const c = make();
    c.select({ place: 'coast' });
    c.advance(TRANSITION_SECONDS / 2);
    const before = c.soundscapeParams().waves;
    c.cancelPlaceChange('forest');
    expect(c.soundscapeParams().waves).toBeCloseTo(before);
    c.advance(TRANSITION_SECONDS);
    expect(c.soundscapeParams().waves).toBe(0);
  });

  it('補間の曲線は 0 と 1 で止まり、真ん中で 0.5 を通る', () => {
    expect(easeInOut(-1)).toBe(0);
    expect(easeInOut(0.5)).toBe(0.5);
    expect(easeInOut(2)).toBe(1);
  });
});
