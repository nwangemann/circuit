import { describe, expect, it } from 'vitest';
import { BAY_COUNT, BOUNDS, COLLIDERS, landingStation, type Station } from './layout.ts';
import { OVERTURE, PREVIEW, createOverture, overtureAt, previewAt } from './overture.ts';
import type { Space } from './route.ts';
import { MASTS, mastSpots } from './scatter.ts';

const BOARDS = 7;

/** The landing's resting view on a wide window and on a phone: where the show ends. */
const WIDE = landingStation({ aspect: 16 / 9 });
const PHONE = landingStation({ aspect: 0.46 });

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

  it('runs the swarm in its stages: lift with the pulse, form, then the drop with the name', () => {
    expect(at(0).swarm).toEqual({ lift: 0, form: 0, drop: 0 });
    const { form, drop, rise } = OVERTURE.swarm;
    expect(at(OVERTURE.pulse.from).swarm.lift).toBe(0);
    expect(at(OVERTURE.pulse.to + rise).swarm.lift).toBe(1);
    expect(at(form.from).swarm.form).toBe(0);
    expect(at(form.from + form.span / 2).swarm.form).toBeCloseTo(0.5, 6);
    expect(at(form.from + form.span).swarm.form).toBeCloseTo(1, 9);
    expect(at(drop.from).swarm.drop).toBe(0);
    expect(at(drop.from + drop.span).swarm.drop).toBeCloseTo(1, 9);
    // The drop and the name run over the same time.
    expect(drop.from).toBe(OVERTURE.name.from);
    expect(drop.span).toBeCloseTo(OVERTURE.name.to - OVERTURE.name.from, 9);
    for (const t of times(0.05)) expect(at(t).swarm.drop).toBeCloseTo(at(t).name, 9);
    // The monogram hangs between the stream and the drop.
    expect(form.from + form.span).toBeLessThanOrEqual(drop.from);
    expect(at(OVERTURE.duration).swarm).toEqual({ lift: 1, form: 1, drop: 1 });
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
    // The show is done at `duration`, but the volley runs on to `volley.to`: that is the end.
    overtureAt(OVERTURE.duration, WIDE, ran);
    expect(ran.done).toBe(true);
    overtureAt(OVERTURE.volley.to, WIDE, ran);
    expect(ran).toEqual(at(OVERTURE.volley.to));
    expect(ran.volley).toBe(1);
    expect(at(1e9)).toEqual(ran);
    expect(overtureAt(3, WIDE, ran)).toEqual(at(3));
    expect(at(-1)).toEqual(at(0));
  });
});

describe('the pulse in the opening show', () => {
  it('is hidden until it sets off, shows while it runs, and goes out once it is home', () => {
    expect(at(0).pulseGlow).toBe(0);
    expect(at(1.5).pulseGlow).toBe(1);
    expect(at(OVERTURE.pulse.to + OVERTURE.pulse.fade / 2).pulseGlow).toBeCloseTo(0.5, 5);
    expect(at(OVERTURE.duration).pulseGlow).toBe(0);
    for (const t of times(0.1)) expect(at(t).pulseHold).toBe(1);
  });
});

const preview = (t: number, space: Space | null, strength = 1, still = false) =>
  previewAt(t, space, strength, still, make());
/** Which places are answering. */
const lit = (o: ReturnType<typeof make>) => ({
  garage: o.garage > 1,
  bays: Array.from(o.bays).some((v) => v > 1),
  ring: o.ring > 1,
  pulse: o.pulseGlow > 0,
});

describe('previewAt', () => {
  const SPACES: readonly Space[] = ['drive', 'career', 'projects', 'contact'];
  it('answers each destination at its own place and leaves the others at rest', () => {
    // A moment when each answer is up: the garage's flare, a crest on the bays, the ring's swell.
    expect(lit(preview(0.1, 'career'))).toEqual({
      garage: true,
      bays: false,
      ring: false,
      pulse: false,
    });
    expect(lit(preview(0.1, 'projects'))).toEqual({
      garage: false,
      bays: true,
      ring: false,
      pulse: false,
    });
    expect(lit(preview(PREVIEW.ring.period / 2, 'contact'))).toEqual({
      garage: false,
      bays: false,
      ring: true,
      pulse: false,
    });
    expect(lit(preview(0.5, 'drive'))).toEqual({
      garage: false,
      bays: false,
      ring: false,
      pulse: true,
    });
  });

  it('holds each answer steady under reduced motion', () => {
    for (const space of SPACES) {
      const a = preview(0.3, space, 1, true);
      const b = preview(2.9, space, 1, true);
      expect([a.garage, a.ring, a.pulse, a.pulseHold, ...a.bays]).toEqual([
        b.garage,
        b.ring,
        b.pulse,
        b.pulseHold,
        ...b.bays,
      ]);
    }
    expect(preview(0, 'career', 1, true).garage).toBe(PREVIEW.garage.hold);
    expect(preview(0, 'drive', 1, true).pulseHold).toBe(1);
  });
});
