import { describe, expect, it } from 'vitest';
import { type SpiralSetup, chainLinks, fractalChain } from './spiral.ts';

const SETUP: SpiralSetup = {
  radius: 2.4,
  shrink: 0.74,
  gap: 0.3,
  turns: 1.25,
  inner: 0.14,
  halfWidth: 9.3,
  legX: 8.5,
  drop: 11,
  grid: 7,
  fill: 0.88,
  least: 0.18,
};

describe('chainLinks', () => {
  const links = chainLinks(SETUP);

  it('starts in the middle and makes each spiral a fixed share of the one before', () => {
    expect(links[0]).toEqual({ x: 0, y: 0, radius: 2.4, index: 0 });
    expect(links.length).toBeGreaterThan(5);
    for (let i = 1; i < links.length; i++) {
      expect(links[i]!.radius / links[i - 1]!.radius).toBeCloseTo(SETUP.shrink, 9);
      expect(links[i]!.radius).toBeGreaterThanOrEqual(SETUP.least);
    }
  });

  it('keeps neighbours a gap apart, never overlapping', () => {
    for (let i = 1; i < links.length; i++) {
      const a = links[i - 1]!;
      const b = links[i]!;
      const apart = Math.hypot(b.x - a.x, b.y - a.y) - a.radius - b.radius;
      expect(apart).toBeGreaterThan(-1e-9);
      expect(apart).toBeLessThan(SETUP.gap + 1e-9);
    }
  });

  it('runs across while a spiral fits, then down at the leg, and stops at the drop', () => {
    const across = links.filter((l) => l.y === 0);
    const down = links.filter((l) => l.y < 0);
    expect(across.length).toBeGreaterThan(1);
    expect(down.length).toBeGreaterThan(1);
    for (const l of across) expect(l.x + l.radius).toBeLessThanOrEqual(SETUP.halfWidth);
    for (const l of down) {
      expect(l.x).toBe(SETUP.legX);
      expect(l.y - l.radius).toBeGreaterThanOrEqual(-SETUP.drop);
    }
    for (let i = 1; i < down.length; i++) expect(down[i]!.y).toBeLessThan(down[i - 1]!.y);
  });
});

describe('fractalChain', () => {
  const cells = fractalChain(SETUP);
  const links = chainLinks(SETUP);

  it('is the same whichever side it is seen from', () => {
    const keys = new Set(cells.map((c) => `${c.x.toFixed(4)},${c.y.toFixed(4)}`));
    for (const c of cells.filter((cell) => cell.link > 0)) {
      expect(keys.has(`${(-c.x).toFixed(4)},${c.y.toFixed(4)}`)).toBe(true);
    }
  });

  it('draws every spiral with the same number of cubes, each in cubes of its own size', () => {
    const count = (link: number) => cells.filter((c) => c.link === link && c.x > 0).length;
    const first = cells.filter((c) => c.link === 0).length;
    expect(first).toBeGreaterThan(40);
    for (const l of links.slice(1)) {
      expect(count(l.index)).toBe(count(1));
      const cell = cells.find((c) => c.link === l.index)!;
      expect(cell.size).toBeCloseTo((l.radius / SETUP.grid) * SETUP.fill, 9);
    }
  });

  it('keeps each spiral inside its radius, with no two cubes in one cell', () => {
    for (const l of links) {
      const own = cells.filter((c) => c.link === l.index && c.x >= (l.index === 0 ? -99 : 0));
      const pitch = l.radius / SETUP.grid;
      for (const c of own) {
        expect(Math.hypot(c.x - l.x, c.y - l.y)).toBeLessThanOrEqual(l.radius + pitch);
      }
      expect(new Set(own.map((c) => `${c.x.toFixed(4)},${c.y.toFixed(4)}`)).size).toBe(own.length);
    }
  });

  it('counts the way out from 0 in the middle to 1 at the last spiral', () => {
    expect(cells.find((c) => c.link === 0)!.reach).toBe(0);
    expect(Math.max(...cells.map((c) => c.reach))).toBe(1);
  });
});
