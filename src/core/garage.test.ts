import { describe, expect, it } from 'vitest';
import { PROFILE } from '../content/resume.ts';
import {
  BEAMS,
  PROP_CLEAR,
  ROOM,
  ROOM_LIGHT,
  SCREENS,
  TABLE,
  WALL_NAME,
  garageToWorld,
  haloSpots,
  lightStrips,
  propFootprints,
  screenFrames,
  shellBoxes,
} from './garage.ts';
import { signLines, signWidth } from './glyphs.ts';
import { FASCIA, GARAGE, SIGN, SOLIDS } from './layout.ts';
import { PALETTE } from './palette.ts';
describe('the shell', () => {
  it('stands its three walls on the colliders, and leaves the opening free', () => {
    const walls = shellBoxes().filter((b) => b.colour === 'garageWall');
    expect(walls).toHaveLength(3);
    for (const wall of walls) {
      const [wx, wz] = garageToWorld(wall.at[0], wall.at[2]);
      const match = SOLIDS.garageWalls.some(
        (c) => c.kind === 'box' && Math.abs(c.x - wx) < 1e-9 && Math.abs(c.z - wz) < 1e-9,
      );
      expect(match).toBe(true);
    }
    // Nothing of the shell below the fascia stands in the opening.
    for (const b of shellBoxes()) {
      const front = b.at[2] + b.size[2] / 2 >= GARAGE.deep / 2 - 0.01;
      const low = b.at[1] - b.size[1] / 2 < FASCIA.y - FASCIA.height / 2 - 0.01;
      const narrow = b.size[0] < 1;
      if (front && low && !narrow) expect(b.size[1], b.colour).toBeLessThan(0.1);
    }
  });

  it('uses palette colours only', () => {
    for (const b of [...shellBoxes(), ...lightStrips(), ...screenFrames()]) {
      expect(PALETTE[b.colour]).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe('the screens', () => {
  it('are on the back wall, inside the room, clear of each other and of the name', () => {
    const lines = signLines(PROFILE.name);
    const nameHalf = (signWidth(lines) * WALL_NAME.pitch) / SIGN.pitch / 2;
    for (const s of SCREENS) {
      expect(Math.abs(s.x) + s.width / 2).toBeLessThan(ROOM.halfX - ROOM.liner);
      expect(s.y - s.height / 2).toBeGreaterThan(1.1);
      expect(s.y + s.height / 2).toBeLessThan(ROOM.high - BEAMS.height);
      if (s.id !== 'centre') expect(Math.abs(s.x) - s.width / 2).toBeGreaterThan(nameHalf + 0.3);
    }
    for (const a of SCREENS) {
      for (const b of SCREENS) {
        if (a === b) continue;
        const apartX = Math.abs(a.x - b.x) >= (a.width + b.width) / 2 + 0.3;
        const apartY = Math.abs(a.y - b.y) >= (a.height + b.height) / 2 + 0.3;
        expect(apartX || apartY, `${a.id} and ${b.id}`).toBe(true);
      }
    }
  });
});

const overlap = (a: number[], b: number[]) =>
  a[0]! < b[1]! && b[0]! < a[1]! && a[2]! < b[3]! && b[2]! < a[3]!;

describe('the props', () => {
  it('stay clear of the middle 8 m, inside the walls', () => {
    for (const [minX, maxX, minZ, maxZ] of propFootprints()) {
      expect(Math.min(Math.abs(minX), Math.abs(maxX))).toBeGreaterThanOrEqual(PROP_CLEAR);
      expect(Math.max(Math.abs(minX), Math.abs(maxX))).toBeLessThan(ROOM.halfX);
      expect(minZ).toBeGreaterThan(ROOM.backZ);
      expect(maxZ).toBeLessThan(ROOM.frontZ);
    }
  });

  it('keep apart from each other', () => {
    const prints = propFootprints();
    // The wing's stand, blade and end plates are one prop: compare different props only.
    const table = prints.find((p) => Math.abs((p[0] + p[1]) / 2 - TABLE.x) < 1e-9)!;
    for (const p of prints) if (p !== table) expect(overlap(p, table)).toBe(false);
  });
});

describe('the lights', () => {
  it('keeps the halos and the point light inside the room', () => {
    for (const { at } of [...haloSpots(), { at: ROOM_LIGHT.at }]) {
      expect(Math.abs(at[0])).toBeLessThan(ROOM.halfX);
      expect(at[1]).toBeLessThan(ROOM.high);
      expect(at[2]).toBeGreaterThan(ROOM.backZ);
      expect(at[2]).toBeLessThan(ROOM.frontZ);
    }
  });
});
