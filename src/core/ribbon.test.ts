import { describe, expect, it } from 'vitest';
import { PAVED, type PavedShape } from './layout.ts';
import {
  CIRCLE_SEGMENTS,
  arrowMesh,
  band,
  boxOutlines,
  faceUp,
  joined,
  keepWhere,
  pavedMesh,
  ribbon,
  turnPath,
} from './ribbon.ts';
import { TRACK, TRACK_HALF_WIDTH, nearestOnTrack } from './track.ts';

const allUp = (m: ReturnType<typeof ribbon>) => {
  for (let t = 0; t < m.indices.length / 3; t++) if (faceUp(m, t) <= 0) return false;
  return true;
};

describe('ribbon', () => {
  const m = ribbon(TRACK, TRACK_HALF_WIDTH, 0.02);

  it('has two vertices per sample and closes the loop', () => {
    expect(m.positions.length).toBe(TRACK.count * 2 * 3);
    expect(m.indices.length).toBe(TRACK.count * 6);
    expect(Math.max(...m.indices)).toBe(TRACK.count * 2 - 1);
    // The last quad joins back to the first pair.
    expect(m.indices.slice(-6).includes(0)).toBe(true);
  });

  it('puts every vertex at the track edge and at the given height', () => {
    const out = { index: 0, distance: 0, along: 0 };
    for (let v = 0; v < m.positions.length / 3; v += 7) {
      expect(m.positions[v * 3 + 1]).toBeCloseTo(0.02, 6);
      const d = nearestOnTrack(m.positions[v * 3]!, m.positions[v * 3 + 2]!, out).distance;
      expect(d).toBeGreaterThan(TRACK_HALF_WIDTH - 0.05);
      expect(d).toBeLessThan(TRACK_HALF_WIDTH + 0.05);
    }
  });

  it('faces up everywhere', () => {
    expect(allUp(m)).toBe(true);
  });
});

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

  it('is the ribbon when the offsets are the two edges', () => {
    expect(band(TRACK, TRACK_HALF_WIDTH, -TRACK_HALF_WIDTH, 0.02)).toEqual(
      ribbon(TRACK, TRACK_HALF_WIDTH, 0.02),
    );
  });
});

describe('pavedMesh', () => {
  const shapes: readonly PavedShape[] = Object.values(PAVED);
  const m = pavedMesh(shapes, 0.015);

  it('makes two triangles per rectangle and a fan per circle', () => {
    const rects = shapes.filter((s) => s.kind === 'rect').length;
    const circles = shapes.length - rects;
    expect(m.indices.length / 3).toBe(rects * 2 + circles * CIRCLE_SEGMENTS);
  });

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

describe('boxOutlines', () => {
  const boxes = [
    { x: 0, z: 0, heading: 0 },
    { x: 10, z: -4, heading: 0.7 },
  ];
  const m = boxOutlines(boxes, 1.5, 2.2, 0.15, 0.03);

  it('makes four strips per box, facing up', () => {
    expect(m.indices.length).toBe(boxes.length * 4 * 6);
    expect(allUp(m)).toBe(true);
  });

  it('keeps every corner on the edge band of its box, turned by its heading', () => {
    for (let v = 0; v < m.positions.length / 3; v++) {
      const s = boxes[Math.floor(v / 16)]!;
      const dx = m.positions[v * 3]! - s.x;
      const dz = m.positions[v * 3 + 2]! - s.z;
      const along = Math.sin(s.heading) * dx + Math.cos(s.heading) * dz;
      const across = Math.cos(s.heading) * dx - Math.sin(s.heading) * dz;
      expect(Math.abs(along)).toBeLessThanOrEqual(2.2 + 1e-5);
      expect(Math.abs(across)).toBeLessThanOrEqual(1.5 + 1e-5);
      // On the line band: within 0.15 of one of the four edges.
      const fromEdge = Math.min(2.2 - Math.abs(along), 1.5 - Math.abs(across));
      expect(fromEdge).toBeLessThanOrEqual(0.15 + 1e-5);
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

  it('faces up whichever way the path runs and turns', () => {
    const right = turnPath(
      { x: 0, z: 0, heading: 1 },
      { before: 2, radius: 5, turn: -1.5, after: 2 },
      8,
    );
    const left = turnPath(
      { x: 0, z: 0, heading: -2 },
      { before: 2, radius: 5, turn: 1.5, after: 2 },
      8,
    );
    for (const p of [
      right,
      left,
      [
        { x: 0, z: 0 },
        { x: 0, z: -6 },
      ],
    ]) {
      const m = arrowMesh(p, size, 0.03);
      // Two vertices a point, then three for the head; a quad a piece, a triangle for the head.
      expect(m.positions.length).toBe((p.length * 2 + 3) * 3);
      expect(m.indices.length).toBe((p.length - 1) * 6 + 3);
      expect(allUp(m)).toBe(true);
    }
  });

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

describe('keepWhere', () => {
  const whole = ribbon(TRACK, TRACK_HALF_WIDTH, 0.02);
  it('keeps every triangle when all pass, and none when none do', () => {
    expect(keepWhere(whole, () => true).indices.length).toBe(whole.indices.length);
    expect(keepWhere(whole, () => false).positions.length).toBe(0);
  });
  it('keeps only triangles on the wanted side, facing up, with no unused vertex', () => {
    const part = keepWhere(whole, (x) => x > 60);
    expect(part.indices.length).toBeGreaterThan(0);
    expect(part.indices.length).toBeLessThan(whole.indices.length);
    expect(allUp(part)).toBe(true);
    const used = new Set(part.indices);
    expect(used.size).toBe(part.positions.length / 3);
    for (let i = 0; i < part.positions.length; i += 3) {
      expect(part.positions[i]!).toBeGreaterThan(60 - 2 * TRACK_HALF_WIDTH);
      expect(part.positions[i + 1]!).toBeCloseTo(0.02);
    }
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
