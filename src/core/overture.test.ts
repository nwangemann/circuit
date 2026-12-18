import { describe, expect, it } from 'vitest';
import { BAY_COUNT, BOUNDS, COLLIDERS, type Station } from './layout.ts';
import { OVERTURE, createOverture, overtureAt, pulseReaches } from './overture.ts';
import { MASTS, lapBoardSpots, mastSpots } from './scatter.ts';
import { nearestOnTrack, trackLength } from './track.ts';

const BOARDS = 7;

/** The grid view on a wide window and on a phone: the resting views the show ends at. */
const WIDE: Station = {
  position: [68.4, 1.6, 47.5],
  target: [70.6, 6.2, -60],
  focus: [70.6, 6.2, -60],
};
const PHONE: Station = {
  position: [70.2, 2.4, 49],
  target: [70.4, 6.5, -60],
  focus: [70.4, 6.5, -60],
};

const make = () => createOverture(MASTS.count, BOARDS, BAY_COUNT);
const at = (t: number, rest: Station = WIDE) => overtureAt(t, rest, make());
const times = (step = 0.01) =>
  Array.from({ length: Math.round(OVERTURE.duration / step) + 1 }, (_, i) => i * step);

describe('overtureAt', () => {
  it('is dark at the start, with the camera high at its first pose', () => {
    const o = at(0);
    for (const levels of [o.masts, o.boards, o.bays, o.lamps]) {
      expect(Array.from(levels).every((v) => v === 0)).toBe(true);
    }
    expect([o.pulse, o.name, o.ring, o.garage, o.card]).toEqual([0, 0, 0, 0, 0]);
    expect(o.position).toEqual([...OVERTURE.camera.from]);
    expect(o.target).toEqual([...OVERTURE.camera.lookFrom]);
    expect(o.done).toBe(false);
  });

  it('is fully lit at the end, with the lamps out and the camera at the resting view', () => {
    for (const rest of [WIDE, PHONE]) {
      const o = at(OVERTURE.duration, rest);
      for (const levels of [o.masts, o.boards, o.bays]) {
        expect(Array.from(levels).every((v) => v === 1)).toBe(true);
      }
      expect([o.pulse, o.name, o.ring, o.garage, o.card]).toEqual([1, 1, 1, 1, 1]);
      expect(Array.from(o.lamps).every((v) => v === OVERTURE.lamps.rest)).toBe(true);
      expect(o.position).toEqual([...rest.position]);
      expect(o.target).toEqual([...rest.target]);
      expect(o.done).toBe(true);
    }
  });

  it('never dims a light once it is on, the garage flare and the lamps apart', () => {
    let before = at(0);
    for (const t of times()) {
      const o = at(t);
      for (const key of ['masts', 'boards', 'bays'] as const) {
        o[key].forEach((v, i) => expect(v).toBeGreaterThanOrEqual(before[key][i]!));
      }
      for (const key of ['pulse', 'name', 'ring', 'card'] as const) {
        expect(o[key]).toBeGreaterThanOrEqual(before[key]);
      }
      before = o;
    }
  });

  it('strikes the masts and the lap boards in order as the pulse reaches them', () => {
    for (const count of [MASTS.count, BOARDS]) {
      for (let i = 0; i < count; i++) {
        const reach = pulseReaches(i, count);
        if (i > 0) expect(reach).toBeGreaterThan(pulseReaches(i - 1, count));
        const key = count === BOARDS ? 'boards' : 'masts';
        const just = at(reach - 1e-6);
        expect(just[key][i]).toBe(0);
        expect(just.pulse).toBeCloseTo((i + 0.5) / count, 4);
        expect(at(reach + OVERTURE.strike / 2)[key][i]).toBeCloseTo(0.5, 6);
        expect(at(reach + OVERTURE.strike)[key][i]).toBe(1);
      }
    }
  });

  it('strikes each where it really stands: within 0.15 s of the pulse passing', () => {
    const near = { index: 0, distance: 0, along: 0 };
    const speed = trackLength / (OVERTURE.pulse.to - OVERTURE.pulse.from);
    for (const spots of [mastSpots(), lapBoardSpots(BOARDS)]) {
      let last = -1;
      spots.forEach((spot, i) => {
        const along = nearestOnTrack(spot.x, spot.z, near).along;
        expect(along).toBeGreaterThan(last);
        last = along;
        const passes = OVERTURE.pulse.from + along / speed;
        expect(Math.abs(pulseReaches(i, spots.length) - passes)).toBeLessThan(0.15);
      });
    }
  });

  it('lights the name, the bays, the ring and the garage in the order of the show', () => {
    expect(at(OVERTURE.name.from).name).toBe(0);
    expect(at((OVERTURE.name.from + OVERTURE.name.to) / 2).name).toBeCloseTo(0.5, 6);
    const mid = at(OVERTURE.bays.from + 2.5 * OVERTURE.bays.gap + 1e-9);
    expect(Array.from(mid.bays).map((v) => (v > 0 ? 1 : 0))).toEqual([1, 1, 1, 0, 0, 0]);
    expect(at(OVERTURE.garage.from).garage).toBe(0);
    expect(at(OVERTURE.garage.from + OVERTURE.garage.rise).garage).toBeCloseTo(
      OVERTURE.garage.peak,
      6,
    );
    expect(OVERTURE.name.to).toBeLessThanOrEqual(OVERTURE.garage.from);
  });

  it('lights the lamps one by one, then puts them out together', () => {
    const { from, gap, out } = OVERTURE.lamps;
    for (let n = 0; n <= 7; n++) {
      const lit = Array.from(at(from + (n - 0.5) * gap).lamps).filter((v) => v === 1).length;
      expect(lit).toBe(n);
    }
    expect(from + 6 * gap).toBeLessThan(out);
    expect(Array.from(at(out - 1e-6).lamps)).toEqual([1, 1, 1, 1, 1, 1, 1]);
    expect(Array.from(at(out).lamps)).toEqual(Array.from({ length: 7 }, () => OVERTURE.lamps.rest));
    expect(at(out).card).toBe(0);
  });

  it('keeps the camera inside the boundary, above the ground and clear of solid things', () => {
    for (const rest of [WIDE, PHONE]) {
      for (const t of times()) {
        const [x, y, z] = at(t, rest).position;
        expect(x).toBeGreaterThan(BOUNDS.minX);
        expect(x).toBeLessThan(BOUNDS.maxX);
        expect(z).toBeGreaterThan(BOUNDS.minZ);
        expect(z).toBeLessThan(BOUNDS.maxZ);
        expect(y).toBeGreaterThanOrEqual(rest.position[1]);
        // Nothing solid is taller than the masts.
        if (y > MASTS.height + 2) continue;
        for (const c of COLLIDERS) {
          const gap =
            c.kind === 'circle'
              ? Math.hypot(x - c.x, z - c.z) - c.r
              : Math.hypot(
                  Math.max(Math.abs(x - c.x) - c.halfX, 0),
                  Math.max(Math.abs(z - c.z) - c.halfZ, 0),
                );
          expect(gap).toBeGreaterThan(2);
        }
        for (const m of mastSpots()) expect(Math.hypot(x - m.x, z - m.z)).toBeGreaterThan(2);
      }
    }
  });

  it('moves the camera smoothly, always downward, and arrives along the line of the view', () => {
    let before = at(0).position;
    let fastest = 0;
    for (const t of times()) {
      const now = at(t).position;
      expect(now[1]).toBeLessThanOrEqual(before[1] + 1e-9);
      fastest = Math.max(
        fastest,
        Math.hypot(now[0] - before[0], now[1] - before[1], now[2] - before[2]),
      );
      before = now;
    }
    // No jump: under 1.2 m in a hundredth of a second, on a path about 290 m long.
    expect(fastest).toBeLessThan(1.2);
    const late = at(OVERTURE.camera.settle - 0.5).position;
    expect(late[2]).toBeGreaterThan(WIDE.position[2]);
    expect(Math.abs(late[0] - WIDE.position[0])).toBeLessThan(0.5);
    expect(at(OVERTURE.camera.settle).position).toEqual([...WIDE.position]);
  });

  it('gives the same end whether it ran there or skipped there', () => {
    const ran = make();
    for (const t of times(1 / 60)) overtureAt(t, WIDE, ran);
    overtureAt(OVERTURE.duration, WIDE, ran);
    expect(ran).toEqual(at(OVERTURE.duration));
    expect(at(1e9)).toEqual(ran);
    expect(overtureAt(3, WIDE, ran)).toEqual(at(3));
    expect(at(-1)).toEqual(at(0));
  });

  it('writes into the object it is given and makes nothing new', () => {
    const o = make();
    const parts = [o.masts, o.boards, o.bays, o.lamps, o.position, o.target];
    expect(overtureAt(3.3, PHONE, o)).toBe(o);
    expect([o.masts, o.boards, o.bays, o.lamps, o.position, o.target]).toEqual(parts);
    [o.masts, o.boards, o.bays, o.lamps, o.position, o.target].forEach((p, i) =>
      expect(p).toBe(parts[i]),
    );
  });
});
