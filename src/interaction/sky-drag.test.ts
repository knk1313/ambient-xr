import { describe, expect, it } from 'vitest';
import { sunPosition } from '../environment/scene-params.js';
import {
  azimuthDeg,
  azimuthDelta,
  elevationDeg,
  formatHour,
  hourTicksBetween,
  hoursForDrag,
  pointsAtSky,
} from './sky-drag.js';

describe('空をつかんで時刻を回す', () => {
  it('方位は、北（-Z）を 0度、東（+X）を 90度、南を 180度、西を 270度とする', () => {
    expect(azimuthDeg(0, -1)).toBeCloseTo(0);
    expect(azimuthDeg(1, 0)).toBeCloseTo(90);
    expect(azimuthDeg(0, 1)).toBeCloseTo(180);
    expect(azimuthDeg(-1, 0)).toBeCloseTo(270);
  });

  it('方位の差は、360度をまたいでも近い向きの差になる', () => {
    expect(azimuthDelta(350, 10)).toBeCloseTo(20);
    expect(azimuthDelta(10, 350)).toBeCloseTo(-20);
    expect(azimuthDelta(90, 270)).toBeCloseTo(180);
  });

  it('上を向いたレイだけが空をつかめる', () => {
    expect(elevationDeg(0, 1, 0)).toBeCloseTo(90);
    expect(pointsAtSky(0, 1, -1)).toBe(true);
    expect(pointsAtSky(0, 0.1, -1)).toBe(false);
    expect(pointsAtSky(0, -0.5, -1)).toBe(false);
  });

  it('西へ動かすと時刻が進み、東から西まで動かすと 12時間進む', () => {
    expect(hoursForDrag(180)).toBeCloseTo(12);
    expect(hoursForDrag(-15)).toBeCloseTo(-1);
    expect(hoursForDrag(0.01)).toBe(0);
  });

  it('空を回す向きは、太陽の動く向きと同じ', () => {
    // 9時から12時へ進むと、太陽の方位は増える（東から南へ）
    const before = sunPosition(9).azimuthDeg;
    const after = sunPosition(12).azimuthDeg;
    expect(hoursForDrag(azimuthDelta(before, after))).toBeGreaterThan(0);
  });

  it('ちょうどの時をまたいだ回数を数える', () => {
    expect(hourTicksBetween(11.9, 12.1)).toBe(1);
    expect(hourTicksBetween(12.1, 12.4)).toBe(0);
    expect(hourTicksBetween(14.5, 11.5)).toBe(3);
  });

  it('時刻を 10分単位の「時:分」にする', () => {
    expect(formatHour(18.66)).toBe('18:40');
    expect(formatHour(23.99)).toBe('00:00');
    expect(formatHour(-1)).toBe('23:00');
    expect(formatHour(6)).toBe('06:00');
  });
});
