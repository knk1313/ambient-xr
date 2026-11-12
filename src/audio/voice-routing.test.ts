import { describe, expect, it } from 'vitest';
import { nextRouting, SILENCE_DISCONNECT_SECONDS } from './voice-routing.js';

describe('鳴っていない点を HRTF から外す', () => {
  it('音量があれば、つないでおく', () => {
    expect(nextRouting({ connected: false, silentSince: null }, 0.3, 10)).toEqual({ connected: true, silentSince: null });
  });

  it('音量が 0 になっても、音量が下がりきるまではつないでおく', () => {
    const a = nextRouting({ connected: true, silentSince: null }, 0, 10);
    expect(a).toEqual({ connected: true, silentSince: 10 });
    expect(nextRouting(a, 0, 10 + SILENCE_DISCONNECT_SECONDS / 2).connected).toBe(true);
  });

  it(`音量が 0 のまま ${SILENCE_DISCONNECT_SECONDS} 秒たったら外す`, () => {
    const a = nextRouting({ connected: true, silentSince: null }, 0, 10);
    expect(nextRouting(a, 0, 10 + SILENCE_DISCONNECT_SECONDS).connected).toBe(false);
  });

  it('外した後に音量が戻ったら、すぐつなぎ直す', () => {
    expect(nextRouting({ connected: false, silentSince: 3 }, 0.1, 20)).toEqual({ connected: true, silentSince: null });
  });

  it('始めから鳴っていない点は、つながないまま', () => {
    expect(nextRouting({ connected: false, silentSince: null }, 0, 0).connected).toBe(false);
  });
});
