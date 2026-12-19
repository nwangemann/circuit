import { describe, expect, it } from 'vitest';
import { nearestOnTrack, TRACK_HALF_WIDTH } from './track.ts';
import { IDLE, SHOTS, idleShot, shotAt, tourCamera } from './tourCams.ts';

describe('tourCams', () => {
  it('has a shot for every point of the lap', () => {
    for (let a = 0; a < 1; a += 0.001) {
      const i = shotAt(a);
      expect(SHOTS[i], String(a)).toBeDefined();
      const s = SHOTS[i]!;
      const inside = s.from <= s.to ? a >= s.from && a < s.to : a >= s.from || a < s.to;
      expect(inside, String(a)).toBe(true);
    }
  });

  it('stands fixed and crane cameras clear of the road, except the first', () => {
    const near = { index: 0, along: 0, distance: 0 };
    SHOTS.forEach((s, i) => {
      if (s.kind !== 'fixed' && s.kind !== 'crane') return;
      const p: [number, number, number] = [0, 0, 0];
      const t: [number, number, number] = [0, 0, 0];
      tourCamera(s, { x: 0, z: 0, heading: 0 }, 1.6, p, t);
      const d = nearestOnTrack(p[0], p[2], near).distance;
      if (i === 0) {
        expect(d).toBeLessThan(TRACK_HALF_WIDTH);
        expect(p[1]).toBeLessThan(1);
      } else expect(d).toBeGreaterThanOrEqual(6.5);
    });
  });

  it('never takes a chase or close shot for the idle view', () => {
    for (let t = 0; t < IDLE.hold * 40; t += 1) {
      expect(['fixed', 'crane']).toContain(idleShot(t).kind);
    }
  });
});
