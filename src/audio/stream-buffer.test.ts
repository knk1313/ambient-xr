import { describe, expect, it } from 'vitest';
import { StreamBuffer } from './stream-buffer.js';

/** 0, 1, 2, … と増える音を、チャネルごとに offset をずらして作る（planar） */
function ramp(channels: number, samples: number, start: number): Float32Array {
  const out = new Float32Array(channels * samples);
  for (let c = 0; c < channels; c += 1) {
    for (let i = 0; i < samples; i += 1) out[c * samples + i] = start + i + c * 1000;
  }
  return out;
}

describe('受け取った音をためて読み出す', () => {
  it('同じ周波数なら、受け取った順にそのまま出す。チャネルは分かれたまま', () => {
    const buf = new StreamBuffer(2, 64, 8);
    buf.push(ramp(2, 16, 0));
    const out = [new Float32Array(4), new Float32Array(4)];
    buf.read(out, 4, 1);
    expect([...out[0]]).toEqual([0, 1, 2, 3]);
    expect([...out[1]]).toEqual([1000, 1001, 1002, 1003]);
    buf.read(out, 4, 1);
    expect([...out[0]]).toEqual([4, 5, 6, 7]);
    expect(buf.available).toBe(8);
  });

  it('出力の周波数が2倍なら、間を線形補間して半分ずつ進む', () => {
    const buf = new StreamBuffer(1, 64, 4);
    buf.push(ramp(1, 16, 0));
    const out = [new Float32Array(6)];
    buf.read(out, 6, 0.5);
    expect([...out[0]]).toEqual([0, 0.5, 1, 1.5, 2, 2.5]);
    buf.read(out, 6, 0.5);
    expect([...out[0]]).toEqual([3, 3.5, 4, 4.5, 5, 5.5]);
  });

  it('リングの端をまたいでも続けて読める', () => {
    const buf = new StreamBuffer(1, 10, 1);
    const out = [new Float32Array(6)];
    buf.push(ramp(1, 8, 0));
    buf.read(out, 6, 1);
    buf.push(ramp(1, 8, 8));
    buf.read(out, 6, 1);
    expect([...out[0]]).toEqual([6, 7, 8, 9, 10, 11]);
  });

  it('始めは startSamples たまるまで無音にする', () => {
    const buf = new StreamBuffer(1, 64, 10);
    buf.push(ramp(1, 8, 1));
    const out = [new Float32Array(4)];
    buf.read(out, 4, 1);
    expect([...out[0]]).toEqual([0, 0, 0, 0]);
    expect(buf.underruns).toBe(0);
    buf.push(ramp(1, 8, 9));
    buf.read(out, 4, 1);
    expect([...out[0]]).toEqual([1, 2, 3, 4]);
  });

  it('足りなくなったら無音にして数え、またたまるまで待つ', () => {
    const buf = new StreamBuffer(1, 64, 4);
    buf.push(ramp(1, 6, 0));
    const out = [new Float32Array(4)];
    buf.read(out, 4, 1);
    buf.read(out, 4, 1);
    expect([...out[0]]).toEqual([0, 0, 0, 0]);
    expect(buf.underruns).toBe(1);
    buf.push(ramp(1, 2, 6));
    buf.read(out, 4, 1);
    expect([...out[0]]).toEqual([0, 0, 0, 0]); // 4 たまるまでは鳴らさない
    buf.push(ramp(1, 4, 8));
    buf.read(out, 4, 1);
    expect([...out[0]]).toEqual([4, 5, 6, 7]);
  });

  it('入りきらない分は捨てる', () => {
    const buf = new StreamBuffer(1, 8, 1);
    expect(buf.push(ramp(1, 12, 0))).toBe(8);
    expect(buf.available).toBe(8);
  });
});
