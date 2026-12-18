import { describe, expect, it } from 'vitest';
import { PROFILE } from '../content/resume.ts';
import { FIREWORKS, VOLLEY_END, buildVolley, sparkAt, sparksFor } from './fireworks.ts';
import { signCubes, signLines } from './glyphs.ts';
import { SIGN, STATION_FOV_DEG, landingStation } from './layout.ts';
import { OVERTURE, createOverture, overtureAt } from './overture.ts';
import { projectPoint } from './project.ts';
import { TIERS } from './quality.ts';

const WIDE = landingStation({ aspect: 16 / 9 });
const PHONE = landingStation({ aspect: 0.46 });
const CUBES = signCubes(signLines(PROFILE.name));
const NAME_TOP = SIGN.baseY + Math.max(...CUBES.filter((_, i) => i % 3 === 1));
const { shells, trail, burst } = FIREWORKS;

/** Every lit point of one shell at `time`, in the view of a camera at `rest`. */
function litPoints(v: ReturnType<typeof buildVolley>, shell: number, time: number) {
  const out: [number, number, number] = [0, 0, 0];
  const lit: { world: [number, number, number]; x: number; y: number; b: number }[] = [];
  for (let j = 0; j < v.sparks; j++) {
    for (let k = 0; k < trail.points; k++) {
      const b = sparkAt(v, shell, j, k, time, out);
      if (b > 0) lit.push({ world: [...out], x: 0, y: 0, b });
    }
  }
  return lit;
}

const FULL = buildVolley(sparksFor(TIERS.high.sparks));

const at = (t: number) => overtureAt(t, WIDE, createOverture(10, 7, 6));

describe('the volley', () => {
  it('has the points the tiers allow: five shells, their sparks, five trail points each', () => {
    for (const tier of Object.values(TIERS)) {
      const v = buildVolley(sparksFor(tier.sparks));
      expect(v.points).toBeLessThanOrEqual(tier.sparks);
      expect(v.points).toBeGreaterThan(tier.sparks * 0.95);
      expect(v.centre.length).toBe(shells * 3);
      expect(v.velocity.length).toBe(shells * v.sparks * 3);
    }
    expect(sparksFor(4000)).toBe(160);
    expect(sparksFor(2000)).toBe(80);
    expect(sparksFor(1000)).toBe(40);
    expect(FULL.points).toBe(4000);
  });

  it('is the same show from the same seed, and another from another', () => {
    const a = buildVolley(160);
    const b = buildVolley(160);
    expect(b.centre).toEqual(a.centre);
    expect(b.velocity).toEqual(a.velocity);
    expect(buildVolley(160, 7).centre).not.toEqual(a.centre);
    const p: [number, number, number] = [0, 0, 0];
    const q: [number, number, number] = [0, 0, 0];
    expect(sparkAt(a, 2, 31, 1, 6.9, p)).toBe(sparkAt(b, 2, 31, 1, 6.9, q));
    expect(q).toEqual(p);
  });

  it('bursts three at a quarter of a second, then two, as the lamps go out', () => {
    expect(FIREWORKS.bursts).toHaveLength(shells);
    expect(FIREWORKS.bursts[0]).toBe(OVERTURE.lamps.out);
    expect(OVERTURE.volley.from).toBeCloseTo(FIREWORKS.bursts[0]! - FIREWORKS.rise, 9);
    expect(FIREWORKS.bursts[1]! - FIREWORKS.bursts[0]!).toBeCloseTo(0.25, 9);
    expect(FIREWORKS.bursts[2]! - FIREWORKS.bursts[1]!).toBeCloseTo(0.25, 9);
    expect(FIREWORKS.bursts[4]! - FIREWORKS.bursts[3]!).toBeCloseTo(0.25, 9);
    expect(FIREWORKS.colours).toHaveLength(shells);
  });

  it('never flashes: at most three bursts in any second', () => {
    for (const t of FIREWORKS.bursts) {
      const inSecond = FIREWORKS.bursts.filter((b) => b >= t && b < t + 1);
      expect(inSecond.length).toBeLessThanOrEqual(3);
    }
    // Nor do two shells go up before the one ahead has a moment of its own: the rises overlap
    // only the way the bursts do.
    const per = Array.from({ length: 1000 }, (_, i) => 6 + i / 500);
    for (const t of per) {
      expect(FIREWORKS.bursts.filter((b) => b >= t && b < t + 1).length).toBeLessThanOrEqual(3);
    }
  });

  it('keeps every burst whole inside the resting frame, above the name, filling a quarter at most', () => {
    const out: [number, number, number] = [0, 0, 0];
    for (const [aspect, rest] of [
      [16 / 9, WIDE],
      [0.46, PHONE],
    ] as const) {
      for (let s = 0; s < shells; s++) {
        expect(FULL.centre[s * 3 + 1]!).toBeGreaterThan(NAME_TOP);
        const from = FIREWORKS.bursts[s]!;
        let widest = 0;
        let lowest = Infinity;
        let farthest = 0;
        let behind = false;
        for (let t = from; t <= from + burst.life + 0.2; t += 1 / 30) {
          let lo = [Infinity, Infinity];
          let hi = [-Infinity, -Infinity];
          let any = false;
          for (let j = 0; j < FULL.sparks; j++) {
            for (let k = 0; k < trail.points; k++) {
              if (sparkAt(FULL, s, j, k, t, out) <= 0) continue;
              any = true;
              lowest = Math.min(lowest, out[1]);
              const p = projectPoint(rest.position, rest.target, STATION_FOV_DEG, aspect, out);
              behind ||= !p.ahead;
              farthest = Math.max(farthest, Math.abs(p.x), Math.abs(p.y));
              lo = [Math.min(lo[0]!, p.x), Math.min(lo[1]!, p.y)];
              hi = [Math.max(hi[0]!, p.x), Math.max(hi[1]!, p.y)];
            }
          }
          if (any) widest = Math.max(widest, (hi[0]! - lo[0]!) * (hi[1]! - lo[1]!));
        }
        expect(behind).toBe(false);
        expect(lowest).toBeGreaterThan(NAME_TOP);
        expect(farthest).toBeLessThan(0.95);
        // The frame is 2 × 2 in these units, so a quarter of it is 1.
        expect(widest).toBeLessThan(1);
      }
    }
  });

  it('keeps the rising shells hidden by the hill until they clear it, then over the name', () => {
    const out: [number, number, number] = [0, 0, 0];
    for (let s = 0; s < shells; s++) {
      const launched = FIREWORKS.bursts[s]! - FIREWORKS.rise;
      expect(sparkAt(FULL, s, 0, 0, launched - 0.01, out)).toBe(0);
      expect(sparkAt(FULL, s, 0, 0, launched + 0.01, out)).toBeGreaterThan(0);
      expect(out[1]).toBeLessThan(FULL.centre[s * 3 + 1]!);
      // Other sparks wait, dark, until the burst.
      expect(sparkAt(FULL, s, 5, 0, launched + 0.2, out)).toBe(0);
      expect(sparkAt(FULL, s, 0, 0, FIREWORKS.bursts[s]! + 0.3, out)).toBeGreaterThan(0);
    }
  });

  it('is dark before the first shell goes up and after the tail', () => {
    const out: [number, number, number] = [0, 0, 0];
    expect(VOLLEY_END).toBeLessThanOrEqual(OVERTURE.volley.to);
    for (let s = 0; s < shells; s++) {
      for (let j = 0; j < FULL.sparks; j += 7) {
        for (let k = 0; k < trail.points; k++) {
          expect(sparkAt(FULL, s, j, k, FIREWORKS.bursts[0]! - FIREWORKS.rise - 0.01, out)).toBe(0);
          for (const t of [VOLLEY_END + 1e-6, OVERTURE.volley.to, 12, 1e6]) {
            expect(sparkAt(FULL, s, j, k, t, out)).toBe(0);
          }
        }
      }
    }
    expect(litPoints(FULL, 0, OVERTURE.volley.to)).toHaveLength(0);
  });

  it('runs the show’s volley level from the first shell going up to the tail, past the card', () => {
    expect(at(OVERTURE.volley.from - 0.01).volley).toBe(0);
    expect(at(OVERTURE.volley.from).volley).toBe(0);
    expect(at(OVERTURE.duration).volley).toBeGreaterThan(0);
    expect(at(OVERTURE.duration).volley).toBeLessThan(1);
    expect(at(OVERTURE.duration).done).toBe(true);
    expect(at(OVERTURE.volley.to).volley).toBe(1);
    expect(at(1e9).volley).toBe(1);
    expect(OVERTURE.volley.to).toBeGreaterThan(OVERTURE.duration);
  });

  it('fades each spark from its burst and falls, never rising above the burst by more than it flew', () => {
    const out: [number, number, number] = [0, 0, 0];
    for (let s = 0; s < shells; s++) {
      const from = FIREWORKS.bursts[s]!;
      for (let j = 0; j < FULL.sparks; j += 11) {
        let last = Infinity;
        for (let t = from + burst.attack; t < from + burst.life; t += 0.05) {
          const b = sparkAt(FULL, s, j, 0, t, out);
          expect(b).toBeLessThan(last);
          last = b;
          const reach = Math.hypot(out[0] - FULL.centre[s * 3]!, out[2] - FULL.centre[s * 3 + 2]!);
          expect(reach).toBeLessThanOrEqual(burst.speed / burst.drag + 1e-6);
        }
      }
    }
  });
});
