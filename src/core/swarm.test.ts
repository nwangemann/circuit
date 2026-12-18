import { describe, expect, it } from 'vitest';
import { PROFILE } from '../content/resume.ts';
import { signCubes, signLines } from './glyphs.ts';
import { SIGN, STATION_FOV_DEG, landingStation } from './layout.ts';
import { initials } from './monogram.ts';
import { OVERTURE, createOverture, overtureAt } from './overture.ts';
import { projectPoint } from './project.ts';
import {
  SWARM,
  STAGES,
  buildSwarm,
  droneBrightness,
  dronePosition,
  flightOf,
  landedShare,
} from './swarm.ts';
import { nearestOnTrack, trackLength } from './track.ts';

const CUBES = signCubes(signLines(PROFILE.name));
const SWARMING = buildSwarm(CUBES, initials(PROFILE.name));
const N = SWARMING.count;
const WIDE = landingStation({ aspect: 16 / 9 });
const PHONE = landingStation({ aspect: 0.46 });
const show = (t: number, rest = WIDE) => overtureAt(t, rest, createOverture(10, 7, 6));
const where = (d: number, t: number) => dronePosition(SWARMING, d, show(t).swarm, [0, 0, 0]);

describe('the swarm', () => {
  it('has as many drones as the name has cubes, one in each', () => {
    expect(N).toBe(CUBES.length / 3);
    expect(N).toBe(261);
    expect(Array.from(SWARMING.order).toSorted((a, b) => a - b)).toEqual(
      Array.from({ length: N }, (_, i) => i),
    );
    for (const f of [SWARMING.track, SWARMING.ground, SWARMING.monogram, SWARMING.name]) {
      expect(f.length).toBe(N * 3);
    }
    for (let d = 0; d < N; d++) {
      const c = SWARMING.order[d]!;
      expect(SWARMING.name[d * 3]).toBeCloseTo(SIGN.x + CUBES[c * 3]!, 4);
      expect(SWARMING.name[d * 3 + 1]).toBeCloseTo(SIGN.baseY + CUBES[c * 3 + 1]!, 4);
    }
  });

  it('keeps the paths from crossing: every formation runs the same way', () => {
    const near = { index: 0, distance: 0, along: 0 };
    let last = -1;
    for (let d = 0; d < N; d++) {
      const along = nearestOnTrack(SWARMING.track[d * 3]!, SWARMING.track[d * 3 + 2]!, near).along;
      // Along the lap, in order (the very first can sit just before the start line).
      expect(along).toBeGreaterThan(last - 1e-3);
      last = along;
    }
    // The monogram goes left to right, a cell's width at a time, and the name left to right on
    // each line, the top line first.
    const cell = SWARM.monogram.height / 7;
    let column = -Infinity;
    for (let d = 0; d < N; d++) {
      const col = Math.round((SWARMING.monogram[d * 3]! - SWARM.monogram.x) / cell);
      expect(col).toBeGreaterThanOrEqual(column);
      column = col;
    }
    const top = SIGN.baseY + Math.max(...CUBES.filter((_, i) => i % 3 === 1)) / 2;
    let line = 0;
    let x = -Infinity;
    for (let d = 0; d < N; d++) {
      const l = SWARMING.name[d * 3 + 1]! > top ? 0 : 1;
      expect(l).toBeGreaterThanOrEqual(line);
      if (l !== line) x = -Infinity;
      line = l;
      expect(SWARMING.name[d * 3]!).toBeGreaterThanOrEqual(x);
      x = SWARMING.name[d * 3]!;
    }
  });

  it('hangs the ribbon 15 to 30 m over the track’s centre line', () => {
    const near = { index: 0, distance: 0, along: 0 };
    for (let d = 0; d < N; d++) {
      const y = SWARMING.track[d * 3 + 1]!;
      expect(y).toBeGreaterThanOrEqual(15);
      expect(y).toBeLessThanOrEqual(30);
      expect(
        nearestOnTrack(SWARMING.track[d * 3]!, SWARMING.track[d * 3 + 2]!, near).distance,
      ).toBeLessThan(0.1);
    }
  });

  it('draws the monogram about 30 m tall', () => {
    const ys = Array.from({ length: N }, (_, d) => SWARMING.monogram[d * 3 + 1]!);
    const height = Math.max(...ys) - Math.min(...ys);
    expect(height).toBeGreaterThan(26);
    expect(height).toBeLessThanOrEqual(SWARM.monogram.height);
  });

  it('has the whole monogram in the resting frame at 16/9 and on a phone while it is held', () => {
    for (const [aspect, rest] of [
      [16 / 9, WIDE],
      [0.46, PHONE],
    ] as const) {
      const views = [
        [rest.position, rest.target],
        // And the camera as it really is while the monogram hangs there, before the drop.
        ...[STAGES.form.from + STAGES.form.span, OVERTURE.swarm.drop.from].map((t) => {
          const o = show(t, rest);
          return [o.position, o.target] as const;
        }),
      ];
      for (const [position, target] of views) {
        for (let d = 0; d < N; d++) {
          const p = projectPoint(position, target, STATION_FOV_DEG, aspect, [
            SWARMING.monogram[d * 3]!,
            SWARMING.monogram[d * 3 + 1]!,
            SWARMING.monogram[d * 3 + 2]!,
          ]);
          expect(p.ahead).toBe(true);
          expect(Math.abs(p.x)).toBeLessThan(0.95);
          expect(Math.abs(p.y)).toBeLessThan(0.95);
        }
      }
    }
  });

  it('is dark and on the ground at the start', () => {
    for (let d = 0; d < N; d++) {
      expect(droneBrightness(SWARMING, d, show(0).swarm)).toBe(0);
      expect(where(d, 0)[1]).toBeCloseTo(SWARM.ground, 5);
    }
  });

  it('lifts a drone only after the pulse has reached its place on the lap', () => {
    const { from, to } = OVERTURE.pulse;
    for (let d = 0; d < N; d++) {
      const reaches = from + SWARMING.turn[d]! * (to - from);
      expect(where(d, reaches - 1e-6)[1]).toBeCloseTo(SWARM.ground, 5);
      expect(droneBrightness(SWARMING, d, show(reaches - 1e-6).swarm)).toBe(0);
      expect(where(d, reaches + 0.1)[1]).toBeGreaterThan(SWARM.ground);
      // Once its rise is over it hangs in the ribbon.
      const up = where(d, reaches + SWARM.flight.lift + 1e-6);
      if (reaches + SWARM.flight.lift < OVERTURE.swarm.form.from) {
        expect(up[1]).toBeCloseTo(SWARMING.track[d * 3 + 1]!, 3);
      }
    }
  });

  it('has each drone in the ribbon when it sets off, and all gathered before the name', () => {
    const out: [number, number, number] = [0, 0, 0];
    const { form, drop } = OVERTURE.swarm;
    for (let d = 0; d < N; d++) {
      const off = form.from + SWARMING.turn[d]! * (form.span - SWARM.flight.form);
      dronePosition(SWARMING, d, show(off).swarm, out);
      for (let k = 0; k < 3; k++) expect(out[k]).toBeCloseTo(SWARMING.track[d * 3 + k]!, 2);
      const held = show(drop.from).swarm;
      dronePosition(SWARMING, d, held, out);
      for (let k = 0; k < 3; k++) expect(out[k]).toBeCloseTo(SWARMING.monogram[d * 3 + k]!, 3);
      expect(droneBrightness(SWARMING, d, held)).toBe(1);
    }
  });

  it('keeps every drone at least 6 m from the camera’s path', () => {
    const out: [number, number, number] = [0, 0, 0];
    for (const rest of [WIDE, PHONE]) {
      for (let t = 0; t <= OVERTURE.duration + 1e-9; t += 0.02) {
        const o = show(t, rest);
        for (let d = 0; d < N; d++) {
          dronePosition(SWARMING, d, o.swarm, out);
          const gap = Math.hypot(
            out[0] - o.position[0],
            out[1] - o.position[1],
            out[2] - o.position[2],
          );
          expect(gap).toBeGreaterThan(6);
        }
      }
    }
  });

  it('completes the name before the seventh lamp, and each cube lights as its drone lands', () => {
    const { from, gap } = OVERTURE.lamps;
    expect(OVERTURE.name.to).toBeLessThan(from + 6 * gap);
    expect(show(OVERTURE.name.to).swarm.drop).toBe(1);
    expect(landedShare(show(OVERTURE.name.from).swarm.drop)).toBe(0);
    expect(landedShare(1)).toBe(1);
    // A drone has landed exactly when the share of the name that is lit has reached its turn.
    for (const t of [4.5, 4.8, 5.0, 5.2, 5.35]) {
      const { swarm } = show(t);
      const share = landedShare(swarm.drop);
      for (let d = 0; d < N; d++) {
        const landed =
          flightOf(swarm.drop, STAGES.drop.span, SWARM.flight.drop, SWARMING.turn[d]!) === 1;
        expect(landed).toBe(share >= SWARMING.turn[d]!);
      }
    }
  });

  it('ends as the name: every drone in its cube and out, ran or skipped', () => {
    const end = show(OVERTURE.duration).swarm;
    expect(end).toEqual({ lift: 1, form: 1, drop: 1 });
    const out: [number, number, number] = [0, 0, 0];
    for (let d = 0; d < N; d++) {
      dronePosition(SWARMING, d, end, out);
      for (let k = 0; k < 3; k++) expect(out[k]).toBeCloseTo(SWARMING.name[d * 3 + k]!, 3);
      expect(droneBrightness(SWARMING, d, end)).toBe(0);
    }
    expect(show(1e9).swarm).toEqual(end);
    expect(show(OVERTURE.name.to).swarm).toEqual(end);
  });

  it('runs the lift over the pulse and never faster than the lap allows', () => {
    // The lap is long and the rise short: a drone in the ribbon is on its way round, not ahead.
    expect(STAGES.lift.span).toBeCloseTo(OVERTURE.pulse.to - OVERTURE.pulse.from + 0.5, 9);
    expect(trackLength).toBeGreaterThan(500);
  });
});
