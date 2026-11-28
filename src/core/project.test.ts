import { describe, expect, it } from 'vitest';
import { projectPoint } from './project.ts';

describe('projectPoint', () => {
  const eye = [0, 2, 10] as const;
  const at = [0, 2, 0] as const;

  it('puts the target in the middle and what is behind the camera behind', () => {
    const p = projectPoint(eye, at, 50, 1.5, at);
    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(0);
    expect(p.ahead).toBe(true);
    expect(projectPoint(eye, at, 50, 1.5, [0, 2, 20]).ahead).toBe(false);
  });

  it('has +X on the right when looking toward −Z, and up at the top', () => {
    expect(projectPoint(eye, at, 50, 1.5, [1, 2, 0]).x).toBeGreaterThan(0);
    expect(projectPoint(eye, at, 50, 1.5, [0, 3, 0]).y).toBeGreaterThan(0);
  });

  it('reaches the edge of the view at half the field of view', () => {
    const half = 10 * Math.tan((50 * Math.PI) / 360);
    expect(projectPoint(eye, at, 50, 1.5, [0, 2 + half, 0]).y).toBeCloseTo(1);
    expect(projectPoint(eye, at, 50, 1.5, [half * 1.5, 2, 0]).x).toBeCloseTo(1);
  });
});
