import { describe, expect, it } from 'vitest';
import { BAY_COUNT, BOUNDS, COLLIDERS, landingStation, type Station } from './layout.ts';
import {
  OVERTURE,
  PREVIEW,
  createOverture,
  overtureAt,
  previewAt,
  pulseReaches,
  stepPreviewStrength,
} from './overture.ts';
import type { Space } from './route.ts';
import { MASTS, mastSpots } from './scatter.ts';
import { yearMarkSpots } from './layout.ts';
import { nearestOnTrack, trackLength } from './track.ts';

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
    const marks = yearMarkSpots(['2012', '2014', '2016', '2018', '2020', '2022', '2024']);
    const alongs = [
      mastSpots().map((spot) => nearestOnTrack(spot.x, spot.z, near).along),
      marks.map((mark) => mark.from),
    ];
    for (const list of alongs) {
      let last = -1;
      list.forEach((along, i) => {
        expect(along).toBeGreaterThan(last);
        last = along;
        const passes = OVERTURE.pulse.from + along / speed;
        expect(Math.abs(pulseReaches(i, list.length) - passes)).toBeLessThan(0.15);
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
    // The name is lit by the swarm landing in it, which runs on past the garage's flare and
    // the first lamps, and ends before the last lamp.
    expect(OVERTURE.name.from).toBeGreaterThanOrEqual(OVERTURE.pulse.to);
    expect(OVERTURE.name.to).toBeLessThan(OVERTURE.lamps.from + 6 * OVERTURE.lamps.gap);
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
const rests = (o: ReturnType<typeof make>) => {
  for (const levels of [o.masts, o.boards, o.bays]) {
    expect(Array.from(levels).every((v) => v === 1)).toBe(true);
  }
  expect([o.name, o.ring, o.garage, o.card, o.pulseGlow]).toEqual([1, 1, 1, 1, 0]);
  expect(Array.from(o.lamps).every((v) => v === OVERTURE.lamps.rest)).toBe(true);
};

/** Which places are answering. */
const lit = (o: ReturnType<typeof make>) => ({
  garage: o.garage > 1,
  bays: Array.from(o.bays).some((v) => v > 1),
  ring: o.ring > 1,
  pulse: o.pulseGlow > 0,
});

describe('previewAt', () => {
  const SPACES: readonly Space[] = ['drive', 'career', 'projects', 'contact'];
  it('is the end of the show with nothing pointed at, or at no strength', () => {
    rests(preview(1, null));
    for (const space of SPACES) rests(preview(1, space, 0));
    // The same as the show's own end, apart from the camera, which it leaves alone.
    const end = at(OVERTURE.duration);
    const rest = preview(3, null);
    expect([rest.name, rest.ring, rest.garage, rest.card, rest.pulseGlow, rest.done]).toEqual([
      end.name,
      end.ring,
      end.garage,
      end.card,
      end.pulseGlow,
      end.done,
    ]);
  });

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

  it('flares the garage, then holds it a little bright while Career is pointed at', () => {
    const { rise, peak, settle, hold } = PREVIEW.garage;
    expect(preview(0, 'career').garage).toBe(1);
    expect(preview(rise, 'career').garage).toBeCloseTo(peak, 5);
    expect(preview(rise + settle, 'career').garage).toBeCloseTo(hold, 5);
    expect(preview(60, 'career').garage).toBeCloseTo(hold, 5);
    expect(preview(60, 'career', 0.5).garage).toBeCloseTo(1 + (hold - 1) / 2, 5);
  });

  it('runs a crest along the bays in order, again every period', () => {
    const { gap, period, lift } = PREVIEW.bays;
    for (let i = 0; i < BAY_COUNT; i++) {
      // Each bay is at its crest `gap` seconds after the one before, and again a period later.
      const crest = i * gap + PREVIEW.bays.width / 2;
      expect(preview(crest, 'projects').bays[i]).toBeCloseTo(1 + lift, 5);
      expect(preview(crest + period, 'projects').bays[i]).toBeCloseTo(1 + lift, 5);
      if (i > 0) expect(preview(crest, 'projects').bays[i - 1]).toBeLessThan(1 + lift);
    }
    for (const t of times(0.05)) {
      for (const v of preview(t, 'projects').bays) {
        expect(v).toBeGreaterThanOrEqual(1);
        expect(v).toBeLessThanOrEqual(1 + lift + 1e-6);
      }
    }
  });

  it('swells the ring and lets it back, every period', () => {
    const { period, lift } = PREVIEW.ring;
    expect(preview(0, 'contact').ring).toBeCloseTo(1, 5);
    expect(preview(period / 2, 'contact').ring).toBeCloseTo(1 + lift, 5);
    expect(preview(period, 'contact').ring).toBeCloseTo(1, 5);
  });

  it('sends a short pulse round the track, a lap at a time, for Drive', () => {
    const { lap, hold } = PREVIEW.drive;
    expect(preview(lap / 4, 'drive').pulse).toBeCloseTo(0.25, 5);
    expect(preview(lap * 1.5, 'drive').pulse).toBeCloseTo(0.5, 5);
    expect(preview(1, 'drive').pulseHold).toBe(hold);
    expect(preview(1, 'drive', 0.4).pulseGlow).toBeCloseTo(0.4, 5);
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

  it('brings an answer up in a tenth of a second and lets it go a little slower', () => {
    let k = 0;
    for (let i = 0; i < 12; i++) k = stepPreviewStrength(k, true, 1 / 120);
    expect(k).toBe(1);
    for (let i = 0; i < 12; i++) k = stepPreviewStrength(k, false, 1 / 120);
    expect(k).toBeGreaterThan(0);
    for (let i = 0; i < 12; i++) k = stepPreviewStrength(k, false, 1 / 120);
    expect(k).toBe(0);
  });
});
