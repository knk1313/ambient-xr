import { describe, expect, it } from 'vitest';
import { SOUNDS } from '../environment/soundscape-params.js';
import { SHORE_X, streamZ } from '../scene-assets/lib/layout.js';
import { EMITTERS, emitterCount } from './emitters.js';

describe('自然音を鳴らす点', () => {
  it('どの音にも、鳴らす点が1つ以上ある', () => {
    for (const sound of SOUNDS) expect(emitterCount(sound)).toBeGreaterThan(0);
  });

  it('波は西の波打ち際、川は北の小川の上にある', () => {
    for (const e of EMITTERS.filter((e) => e.sound === 'waves')) {
      expect(e.position[0]).toBeLessThan(SHORE_X);
    }
    for (const e of EMITTERS.filter((e) => e.sound === 'stream')) {
      expect(e.position[2]).toBeCloseTo(streamZ(e.position[0]));
      expect(e.position[2]).toBeLessThan(0);
    }
  });

  it('鳥は頭より高く、虫は膝より低い', () => {
    for (const e of EMITTERS.filter((e) => e.sound === 'birds')) expect(e.position[1]).toBeGreaterThan(2);
    for (const e of EMITTERS.filter((e) => e.sound === 'insects')) expect(e.position[1]).toBeLessThan(0.5);
  });

  it('どの点も、利用者の立つ位置に重ならない', () => {
    for (const e of EMITTERS) expect(Math.hypot(e.position[0], e.position[2])).toBeGreaterThan(1);
  });
});
