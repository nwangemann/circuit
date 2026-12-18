import { describe, expect, it } from 'vitest';
import { CREW, CREW_ROUTES, CREW_SPOTS, createCrew, stepCrew, type CrewCar } from './crew.ts';
import { ROOM, TURNTABLE, propFootprints } from './garage.ts';
import { START_POSE } from './layout.ts';

const BOX_HEADING = START_POSE.heading;
const PARKED: CrewCar = { x: 0, z: TURNTABLE.z, heading: BOX_HEADING, speed: 0 };
const DT = 1 / 60;

/** Distance from a point to a footprint [minX, maxX, minZ, maxZ]. */
function toBox(x: number, z: number, b: [number, number, number, number]): number {
  return Math.hypot(Math.max(b[0] - x, 0, x - b[1]), Math.max(b[2] - z, 0, z - b[3]));
}

describe('crew', () => {
  it('has every home and spot in the room, clear of the props, and the working spots clear of the car', () => {
    const home = new Set(CREW_ROUTES.map((r) => r.home));
    for (const [name, s] of Object.entries(CREW_SPOTS)) {
      expect(Math.abs(s.x), name).toBeLessThanOrEqual(ROOM.halfX - 0.4);
      expect(s.z, name).toBeGreaterThanOrEqual(ROOM.backZ + 0.4);
      expect(s.z, name).toBeLessThanOrEqual(ROOM.frontZ - 0.4);
      for (const b of propFootprints())
        expect(toBox(s.x, s.z, b), name).toBeGreaterThanOrEqual(0.4);
      if (!home.has(name as never)) {
        expect(Math.hypot(s.x, s.z - TURNTABLE.z), name).toBeGreaterThanOrEqual(CREW.carKeep);
      }
    }
  });

  it('visits every spot with the car parked, keeping clear of the car and of each other', () => {
    const crew = createCrew();
    const seen = crew.members.map(() => new Set<string>());
    for (let n = 0; n < 40 * 60; n++) {
      stepCrew(crew, PARKED, DT, false);
      crew.members.forEach((m, i) => {
        expect(Math.hypot(m.x, m.z - TURNTABLE.z)).toBeGreaterThanOrEqual(CREW.carKeep - 0.01);
        for (let j = i + 1; j < crew.members.length; j++) {
          const o = crew.members[j]!;
          expect(Math.hypot(m.x - o.x, m.z - o.z)).toBeGreaterThanOrEqual(CREW.apart - 0.05);
        }
        for (const s of CREW_ROUTES[i]!.steps) {
          const p = CREW_SPOTS[s.spot];
          if (Math.hypot(m.x - p.x, m.z - p.z) <= CREW.arrive + 1e-6) seen[i]!.add(s.spot);
        }
      });
    }
    CREW_ROUTES.forEach((r, i) => {
      for (const s of r.steps) expect(seen[i]!.has(s.spot), `${i} ${s.spot}`).toBe(true);
    });
  });

  it('stays clear of the car as it drives out, and is home within 6 s', () => {
    const crew = createCrew();
    for (let n = 0; n < 20 * 60; n++) stepCrew(crew, PARKED, DT, false);
    let z = TURNTABLE.z;
    for (let n = 0; n < 6 * 60; n++) {
      z = Math.min(30, z + 10 * DT);
      stepCrew(crew, { x: 0, z, heading: BOX_HEADING, speed: 10 }, DT, false);
      for (const m of crew.members) {
        expect(Math.hypot(m.x, m.z - z)).toBeGreaterThanOrEqual(CREW.carKeep - 0.01);
      }
    }
    crew.members.forEach((m, i) => {
      const h = CREW_SPOTS[CREW_ROUTES[i]!.home];
      expect(Math.hypot(m.x - h.x, m.z - h.z)).toBeLessThanOrEqual(CREW.arrive + 1e-6);
    });
  });

  it('stays at home under reduced motion', () => {
    const crew = createCrew();
    for (let n = 0; n < 10 * 60; n++) stepCrew(crew, PARKED, DT, true);
    crew.members.forEach((m, i) => {
      const h = CREW_SPOTS[CREW_ROUTES[i]!.home];
      expect(m.x).toBe(h.x);
      expect(m.z).toBe(h.z);
    });
  });
});
