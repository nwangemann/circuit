import { describe, expect, it } from 'vitest';
import {
  ANAMORPH,
  anamorphBars,
  anamorphFacing,
  misalignment,
  monogramSlats,
  monogramWidth,
  type AnamorphSetup,
} from './anamorph.ts';
import { GLYPHS } from './glyphs.ts';
import { projectPoint } from './project.ts';

const HEIGHT = 18;
const CELL = HEIGHT / 7;
const SLOT = CELL / ANAMORPH.perCell;
const SLATS = monogramSlats('NW', HEIGHT);

/** Read from 80 m east of the picture, from the chase camera's height, looking west. */
const SETUP: AnamorphSetup = {
  eye: [20, 4.2, -30],
  foot: { x: -60, z: -30 },
  baseY: 3,
  spread: 30,
  seed: 5,
};
const BARS = anamorphBars(SLATS, SETUP);

/** The eye moved `side` metres to its right and `toward` metres toward the picture. */
const from = (side: number, toward = 0): [number, number, number] => [
  SETUP.eye[0] - toward,
  SETUP.eye[1],
  SETUP.eye[2] - side,
];

/** Where the eye, looking at the picture, sees a point in a 16:9 frame. */
const TARGET: [number, number, number] = [SETUP.foot.x, 10, SETUP.foot.z];
const seen = (x: number, y: number, z: number) =>
  projectPoint(SETUP.eye, TARGET, 50, 16 / 9, [x, y, z]);

describe('monogramSlats', () => {
  const lit = [...'NW'].reduce((n, c) => n + GLYPHS[c]!.join('').split('#').length - 1, 0);

  it('cuts every lit cell of the letters into upright slats', () => {
    expect(SLATS).toHaveLength(lit * ANAMORPH.perCell);
    for (const s of SLATS) {
      expect(s.height).toBeCloseTo(CELL, 9);
      expect(s.width).toBeCloseTo(SLOT * ANAMORPH.fill, 9);
    }
  });

  it('fills the height asked for and is centred across', () => {
    const width = monogramWidth(2, HEIGHT);
    expect(width).toBeCloseTo(12 * CELL, 9);
    expect(Math.min(...SLATS.map((s) => s.v - s.height / 2))).toBeCloseTo(0, 9);
    expect(Math.max(...SLATS.map((s) => s.v + s.height / 2))).toBeCloseTo(HEIGHT, 9);
    expect(Math.min(...SLATS.map((s) => s.u))).toBeCloseTo(-width / 2 + SLOT / 2, 9);
    expect(Math.max(...SLATS.map((s) => s.u))).toBeCloseTo(width / 2 - SLOT / 2, 9);
  });

  it('puts the first letter on the left', () => {
    const n = SLATS.slice(0, SLATS.length / 2 - 1);
    expect(Math.max(...n.map((s) => s.u))).toBeLessThan(0);
  });

  it('refuses a letter it has no glyph for', () => {
    expect(() => monogramSlats('N!', HEIGHT)).toThrow();
  });
});

describe('anamorphBars', () => {
  it('lines up exactly from the eye', () => {
    expect(misalignment(BARS, SLATS, SETUP, SETUP.eye).max).toBeLessThan(1e-9);
  });

  it('covers each slat exactly as the eye sees it: same place and same size in the frame', () => {
    BARS.forEach((bar, i) => {
      const slat = SLATS[i]!;
      // The picture faces +X here, so to the reader's right is −Z.
      for (const [du, dv] of [
        [-0.5, -0.5],
        [0.5, 0.5],
      ] as const) {
        const a = seen(bar.x, bar.y + dv * bar.height, bar.z - du * bar.width);
        const b = seen(
          SETUP.foot.x,
          SETUP.baseY + slat.v + dv * slat.height,
          SETUP.foot.z - (slat.u + du * slat.width),
        );
        expect(a.x).toBeCloseTo(b.x, 9);
        expect(a.y).toBeCloseTo(b.y, 9);
      }
    });
  });

  it('comes apart from 20 m to either side: a slat or more out on average, a cell at worst', () => {
    for (const side of [-20, 20]) {
      const off = misalignment(BARS, SLATS, SETUP, from(side));
      expect(off.mean).toBeGreaterThan(SLOT);
      expect(off.max).toBeGreaterThan(CELL);
    }
  });

  it('holds together a metre to either side, and for 8 m either way along the line of sight', () => {
    expect(misalignment(BARS, SLATS, SETUP, from(1)).max).toBeLessThan(SLOT / 4);
    for (const toward of [-8, 8]) {
      expect(misalignment(BARS, SLATS, SETUP, from(0, toward)).max).toBeLessThan(SLOT / 2);
    }
    // Half a second's driving either way (13 m): the worst bar is a little over half a slat out.
    for (const toward of [-13, 13]) {
      const off = misalignment(BARS, SLATS, SETUP, from(0, toward));
      expect(off.mean).toBeLessThan(SLOT / 4);
      expect(off.max).toBeLessThan(SLOT);
    }
  });

  it('spreads the bars evenly over the depth, every one clear of the ground', () => {
    const depths = BARS.map((b) => SETUP.eye[0] - b.x).toSorted((a, b) => a - b);
    expect(depths.at(-1)! - depths[0]!).toBeGreaterThan(SETUP.spread * 0.9);
    expect(depths.at(-1)! - depths[0]!).toBeLessThan(SETUP.spread + 1);
    const steps = depths.slice(1).map((d, i) => d - depths[i]!);
    expect(Math.max(...steps)).toBeLessThan((2 * SETUP.spread) / BARS.length);
    for (const b of BARS) expect(b.y - b.height / 2).toBeGreaterThan(1);
  });

  it('sets neighbours in the picture far apart in depth', () => {
    let apart = 0;
    for (let i = 1; i < BARS.length; i++) apart += Math.abs(BARS[i]!.x - BARS[i - 1]!.x);
    expect(apart / (BARS.length - 1)).toBeGreaterThan(SETUP.spread / 5);
  });

  it('scales each bar by its depth and faces them all at the eye', () => {
    BARS.forEach((bar, i) => {
      expect(bar.width / SLATS[i]!.width).toBeCloseTo(bar.depth, 9);
      expect(bar.height / SLATS[i]!.height).toBeCloseTo(bar.depth, 9);
    });
    // Toward +X: heading π / 2.
    expect(anamorphFacing(SETUP)).toBeCloseTo(Math.PI / 2, 9);
  });

  it('is the same for the same seed and different for another', () => {
    expect(anamorphBars(SLATS, SETUP)).toEqual(BARS);
    expect(anamorphBars(SLATS, { ...SETUP, seed: 6 })).not.toEqual(BARS);
  });
});
