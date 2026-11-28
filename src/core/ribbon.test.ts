import { describe, expect, it } from 'vitest';
import { PAVED, type PavedShape } from './layout.ts';
import { CIRCLE_SEGMENTS, faceUp, pavedMesh, ribbon } from './ribbon.ts';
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
