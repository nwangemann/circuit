import { describe, expect, it } from 'vitest';
import { PROFILE } from '../content/resume.ts';
import {
  BEAMS,
  LAMPS,
  PROP_CLEAR,
  ROOM,
  ROOM_LIGHT,
  SCREENS,
  SCREEN_ATLAS,
  TABLE,
  WALL_NAME,
  garageToWorld,
  haloSpots,
  lightStrips,
  propFootprints,
  screenFrames,
  shellBoxes,
} from './garage.ts';
import { signHeight, signLines, signWidth } from './glyphs.ts';
import { FASCIA, GARAGE, NAME_WALL, PLACE_BOXES, SIGN, SOLIDS, START_POSE } from './layout.ts';
import { PALETTE } from './palette.ts';

describe('the garage frame', () => {
  it('puts the opening on the −X side of the world and the back wall on +X', () => {
    expect(garageToWorld(0, GARAGE.deep / 2)).toEqual([GARAGE.x - GARAGE.deep / 2, GARAGE.z]);
    expect(garageToWorld(0, ROOM.backZ)[0]).toBeCloseTo(NAME_WALL.x);
    // Local +X is the right of the first view: world +Z.
    expect(garageToWorld(1, 0)).toEqual([GARAGE.x, GARAGE.z + 1]);
  });

  it('has the career box on the centre lane, 5 m in from the opening', () => {
    const [x, z] = garageToWorld(0, 2);
    expect(x).toBeCloseTo(START_POSE.x);
    expect(z).toBeCloseTo(START_POSE.z);
    expect(PLACE_BOXES[0]!.place).toBe('career');
  });
});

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

  it('hangs the beams under the roof, across the room', () => {
    for (const z of BEAMS.z) {
      expect(z).toBeGreaterThan(ROOM.backZ);
      expect(z).toBeLessThan(ROOM.frontZ);
    }
  });
});

describe('the name wall', () => {
  const lines = signLines(PROFILE.name);
  const scale = WALL_NAME.pitch / SIGN.pitch;
  const width = signWidth(lines) * scale;
  const height = signHeight(lines) * scale;

  it('fits the name inside the name wall, over the centre screen', () => {
    expect(width).toBeLessThan(NAME_WALL.width);
    expect(WALL_NAME.baseY + height).toBeLessThan(NAME_WALL.y + NAME_WALL.height / 2);
    const centre = SCREENS.find((s) => s.id === 'centre')!;
    expect(centre.y + centre.height / 2).toBeLessThan(WALL_NAME.baseY - 0.2);
    expect(centre.y - centre.height / 2).toBeGreaterThanOrEqual(NAME_WALL.y - NAME_WALL.height / 2);
    expect(centre.width).toBeLessThan(NAME_WALL.width);
  });

  it('keeps the name clear of the roof beams, and in front of the wall', () => {
    expect(WALL_NAME.baseY + height).toBeLessThan(ROOM.high - BEAMS.height);
    expect(WALL_NAME.z).toBeGreaterThan(ROOM.backZ + ROOM.liner);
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

  it('share the atlas without overlapping, each cell in its screen`s proportions', () => {
    for (const s of SCREENS) {
      const [x, y, w, h] = s.atlas;
      expect(x + w).toBeLessThanOrEqual(SCREEN_ATLAS.width);
      expect(y + h).toBeLessThanOrEqual(SCREEN_ATLAS.height);
      expect(w / h).toBeCloseTo(s.width / s.height, 1);
      for (const o of SCREENS) {
        if (o === s) continue;
        const [ox, oy, ow, oh] = o.atlas;
        expect(x + w <= ox || ox + ow <= x || y + h <= oy || oy + oh <= y).toBe(true);
      }
    }
  });

  it('have a frame behind each', () => {
    expect(screenFrames()).toHaveLength(SCREENS.length);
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
  it('puts seven lamps in a row across the fascia, the first on the left from outside', () => {
    expect(LAMPS.x).toHaveLength(7);
    expect(LAMPS.x[6]! - LAMPS.x[0]!).toBeCloseTo(FASCIA.lampSpan);
    // A camera outside looks along −Z, and its right is then +X: the first lamp, on the left,
    // has the smallest x. In the world that is the smallest z.
    expect(LAMPS.x[0]).toBeLessThan(LAMPS.x[6]!);
    expect(garageToWorld(LAMPS.x[0]!, LAMPS.z)[1]).toBeLessThan(
      garageToWorld(LAMPS.x[6]!, LAMPS.z)[1],
    );
    expect(LAMPS.z).toBeGreaterThan(GARAGE.deep / 2);
  });

  it('keeps the halos and the point light inside the room', () => {
    for (const { at } of [...haloSpots(), { at: ROOM_LIGHT.at }]) {
      expect(Math.abs(at[0])).toBeLessThan(ROOM.halfX);
      expect(at[1]).toBeLessThan(ROOM.high);
      expect(at[2]).toBeGreaterThan(ROOM.backZ);
      expect(at[2]).toBeLessThan(ROOM.frontZ);
    }
  });
});
