import { describe, expect, it } from 'vitest';
import { PAVED, type PavedShape } from './layout.ts';
import {
  RING_SEGMENTS,
  arrowMesh,
  band,
  faceUp,
  gridBrackets,
  joined,
  pavedMesh,
  ribbon,
  ringOutlines,
  turnPath,
} from './ribbon.ts';
import { TRACK, nearestOnTrack } from './track.ts';

const allUp = (m: ReturnType<typeof ribbon>) => {
  for (let t = 0; t < m.indices.length / 3; t++) if (faceUp(m, t) <= 0) return false;
  return true;
};

describe('band', () => {
  it('lies between its two offsets, on the side asked for, facing up', () => {
    const out = { index: 0, distance: 0, along: 0 };
    for (const [left, right] of [
      [5.2, 5.0],
      [-5.0, -5.2],
    ] as const) {
      const m = band(TRACK, left, right, 0.03);
      expect(allUp(m)).toBe(true);
      for (let v = 0; v < m.positions.length / 3; v += 5) {
        const d = nearestOnTrack(m.positions[v * 3]!, m.positions[v * 3 + 2]!, out).distance;
        const want = v % 2 === 0 ? left : right;
        expect(d).toBeCloseTo(Math.abs(want), 1);
      }
    }
  });
});

describe('pavedMesh', () => {
  const shapes: readonly PavedShape[] = Object.values(PAVED);
  const m = pavedMesh(shapes, 0.015);

  it('faces up everywhere and keeps to the shapes', () => {
    expect(allUp(m)).toBe(true);
    const pad = pavedMesh([PAVED.pad], 0);
    for (let v = 1; v < pad.positions.length / 3; v++) {
      const dx = pad.positions[v * 3]! - PAVED.pad.x;
      const dz = pad.positions[v * 3 + 2]! - PAVED.pad.z;
      expect(Math.hypot(dx, dz)).toBeCloseTo(PAVED.pad.r, 4);
    }
  });
});

describe('ringOutlines', () => {
  const rings = [
    { x: 0, z: 0, r: 14 },
    { x: 18, z: -28, r: 26 },
  ];
  const m = ringOutlines(rings, 0.3, 0.2, 0.03);

  it('keeps every vertex on the line: inside its circle by the inset, and no further than the line', () => {
    for (let v = 0; v < m.positions.length / 3; v++) {
      const ring = rings[Math.floor(v / (RING_SEGMENTS * 2))]!;
      const d = Math.hypot(m.positions[v * 3]! - ring.x, m.positions[v * 3 + 2]! - ring.z);
      expect(d).toBeCloseTo(v % 2 === 0 ? ring.r - 0.3 : ring.r - 0.5, 4);
      expect(m.positions[v * 3 + 1]).toBeCloseTo(0.03);
    }
  });
});

describe('turnPath', () => {
  // Out of the garage, facing −X, turning right through a quarter.
  const from = { x: 95, z: -3, heading: -Math.PI / 2 };
  const path = turnPath(from, { before: 4, radius: 7, turn: -Math.PI / 2, after: 4 }, 10);

  it('runs straight, turns on its circle, and runs straight again', () => {
    expect(path[0]).toEqual({ x: 95, z: -3 });
    expect(path[1]!.x).toBeCloseTo(91, 6);
    expect(path[1]!.z).toBeCloseTo(-3, 6);
    // A right turn from facing −X ends facing −Z, 7 m to the right of where it began.
    const end = path.at(-2)!;
    expect(end.x).toBeCloseTo(84, 6);
    expect(end.z).toBeCloseTo(-10, 6);
    expect(path.at(-1)!.x).toBeCloseTo(84, 6);
    expect(path.at(-1)!.z).toBeCloseTo(-14, 6);
    // Every point of the arc is on the circle round (91, −10).
    for (const p of path.slice(1, -1)) expect(Math.hypot(p.x - 91, p.z + 10)).toBeCloseTo(7, 6);
  });
});

describe('arrowMesh', () => {
  const size = { halfWidth: 0.35, headHalfWidth: 1.2, headLength: 2.2 };

  it('puts the tip a head length past the last point, along the path', () => {
    const m = arrowMesh(
      [
        { x: 0, z: 0 },
        { x: 0, z: -6 },
      ],
      size,
      0.03,
    );
    const tip = m.positions.length - 3;
    expect(m.positions[tip]).toBeCloseTo(0, 6);
    expect(m.positions[tip + 1]).toBeCloseTo(0.03, 6);
    expect(m.positions[tip + 2]).toBeCloseTo(-8.2, 6);
  });
});

describe('joined', () => {
  it('keeps both meshes, the second with its indices moved on', () => {
    const a = pavedMesh([PAVED.apron], 0);
    const b = pavedMesh([PAVED.garageFloor], 0);
    const both = joined(a, b);
    expect(both.positions.length).toBe(a.positions.length + b.positions.length);
    expect(both.indices.length).toBe(a.indices.length + b.indices.length);
    expect(Math.min(...both.indices.slice(a.indices.length))).toBe(a.positions.length / 3);
    expect(allUp(both)).toBe(true);
  });
});

describe('gridBrackets', () => {
  it('puts each bar ahead of its pose along the heading, facing up', () => {
    const bracket = { across: 2.6, line: 0.15, ahead: 2.1, legs: 1 };
    const poses = [
      { x: 0, z: 0, heading: 0 },
      { x: 10, z: -5, heading: Math.PI / 2 },
    ];
    const m = gridBrackets(poses, bracket, 0.02);
    expect(m.indices.length).toBe(poses.length * 3 * 6);
    expect(allUp(m)).toBe(true);
    poses.forEach((p, i) => {
      // The bar is the first four corners of each pose's twelve.
      const k = i * 12 * 3;
      let x = 0;
      let z = 0;
      for (let c = 0; c < 4; c++) {
        x += m.positions[k + c * 3]! / 4;
        z += m.positions[k + c * 3 + 2]! / 4;
      }
      expect(x).toBeCloseTo(p.x + Math.sin(p.heading) * bracket.ahead, 6);
      expect(z).toBeCloseTo(p.z + Math.cos(p.heading) * bracket.ahead, 6);
    });
  });
});
