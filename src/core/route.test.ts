import { describe, expect, it } from 'vitest';
import {
  DRIVE,
  LANDING,
  SPACES,
  defaultRoute,
  formatRoute,
  parentRoute,
  parseRoute,
  sameRoute,
  spaceRoute,
  stepRoute,
  type Known,
  type Route,
} from './route.ts';

const known: Known = {
  stops: ['origins', 'hovrtek', 'lead'],
  projects: ['solar', 'fore', 'Raindrop'],
};

describe('parseRoute', () => {
  it('reads every kind of link', () => {
    // A bare address is the default view: Career, open at the current role (the last lap).
    const current = { space: 'career', stop: 'lead' };
    expect(parseRoute('', known)).toEqual(current);
    expect(parseRoute('#/', known)).toEqual(current);
    expect(parseRoute('#/drive', known)).toEqual(DRIVE);
    expect(parseRoute('#/Drive/', known)).toEqual(DRIVE);
    expect(parseRoute('#/career', known)).toEqual({ space: 'career', stop: null });
    expect(parseRoute('#/career/hovrtek', known)).toEqual({ space: 'career', stop: 'hovrtek' });
    expect(parseRoute('#/projects/fore', known)).toEqual({ space: 'projects', project: 'fore' });
    expect(parseRoute('#/contact', known)).toEqual({ space: 'contact' });
  });

  it('ignores case and a trailing slash, and returns the canonical id', () => {
    expect(parseRoute('#/Career/HOVRTEK/', known)).toEqual({ space: 'career', stop: 'hovrtek' });
    expect(parseRoute('#projects/raindrop', known)).toEqual({
      space: 'projects',
      project: 'Raindrop',
    });
  });

  it('falls back instead of failing', () => {
    expect(parseRoute('#/saloon', known)).toEqual(defaultRoute(known));
    expect(parseRoute('#/career/nowhere', known)).toEqual({ space: 'career', stop: null });
    expect(parseRoute('#/%E0%A4%A', known)).toEqual(defaultRoute(known));
  });

  it('opens the Career overview by default when there are no stops', () => {
    expect(defaultRoute({ stops: [], projects: [] })).toEqual({ space: 'career', stop: null });
  });
});

describe('the landing', () => {
  it('is the default view only where it is switched on', () => {
    for (const hash of ['', '#', '#/', '#/nowhere', '#/%E0%A4%A']) {
      expect(parseRoute(hash, known, true)).toBe(LANDING);
      expect(parseRoute(hash, known)).toEqual({ space: 'career', stop: 'lead' });
    }
    expect(defaultRoute(known, true)).toBe(LANDING);
    expect(defaultRoute(known).space).toBe('career');
  });

  it('leaves every other link as it is', () => {
    for (const hash of [
      '#/drive',
      '#/career',
      '#/career/hovrtek',
      '#/projects/fore',
      '#/contact',
    ]) {
      expect(parseRoute(hash, known, true)).toEqual(parseRoute(hash, known));
    }
  });

  it('has the bare address as its link, and reads back from it', () => {
    expect(formatRoute(LANDING)).toBe('#/');
    expect(parseRoute(formatRoute(LANDING), known, true)).toBe(LANDING);
    expect(sameRoute(LANDING, { space: 'landing' })).toBe(true);
    expect(sameRoute(LANDING, DRIVE)).toBe(false);
  });

  it('is the top: Escape goes place, Drive, landing, and stays there', () => {
    expect(parentRoute({ space: 'career', stop: 'lead' }, true)).toEqual({
      space: 'career',
      stop: null,
    });
    expect(parentRoute({ space: 'contact' }, true)).toEqual(DRIVE);
    expect(parentRoute(DRIVE, true)).toBe(LANDING);
    expect(parentRoute(LANDING, true)).toBe(LANDING);
    // Where it is switched off, Drive is still the top.
    expect(parentRoute(DRIVE)).toEqual(DRIVE);
  });

  it('has no items to step through', () => {
    expect(stepRoute(LANDING, 1, known)).toBe(LANDING);
    expect(stepRoute(LANDING, -1, known)).toBe(LANDING);
  });
});

describe('formatRoute', () => {
  it('round-trips through parseRoute', () => {
    const routes: Route[] = [
      DRIVE,
      { space: 'career', stop: null },
      { space: 'career', stop: 'lead' },
      { space: 'projects', project: null },
      { space: 'projects', project: 'solar' },
      { space: 'contact' },
    ];
    for (const r of routes) expect(parseRoute(formatRoute(r), known)).toEqual(r);
  });
});

describe('moving around', () => {
  it('opens the overview of each space', () => {
    expect(SPACES.map((s) => formatRoute(spaceRoute(s)))).toEqual([
      '#/drive',
      '#/career',
      '#/projects',
      '#/contact',
    ]);
  });

  it('goes up one level at a time and ends at Drive', () => {
    expect(parentRoute({ space: 'career', stop: 'lead' })).toEqual({ space: 'career', stop: null });
    expect(parentRoute({ space: 'projects', project: null })).toEqual(DRIVE);
    expect(parentRoute({ space: 'contact' })).toEqual(DRIVE);
    expect(parentRoute(DRIVE)).toEqual(DRIVE);
  });

  it('walks the career line and stops at both ends', () => {
    let r: Route = { space: 'career', stop: null };
    r = stepRoute(r, 1, known);
    expect(r).toEqual({ space: 'career', stop: 'origins' });
    expect(stepRoute(r, -1, known)).toEqual(r);
    r = stepRoute(stepRoute(r, 1, known), 1, known);
    expect(r).toEqual({ space: 'career', stop: 'lead' });
    expect(stepRoute(r, 1, known)).toEqual(r);
    expect(stepRoute({ space: 'career', stop: null }, -1, known)).toEqual(r);
  });

  it('goes round the project circle and wraps', () => {
    const last: Route = { space: 'projects', project: 'Raindrop' };
    expect(stepRoute(last, 1, known)).toEqual({ space: 'projects', project: 'solar' });
    expect(stepRoute({ space: 'projects', project: 'solar' }, -1, known)).toEqual(last);
    expect(stepRoute({ space: 'projects', project: null }, 1, known)).toEqual({
      space: 'projects',
      project: 'solar',
    });
  });

  it('leaves Drive and contact alone', () => {
    expect(stepRoute(DRIVE, 1, known)).toEqual(DRIVE);
    expect(stepRoute({ space: 'contact' }, -1, known)).toEqual({ space: 'contact' });
  });

  it('compares routes by value', () => {
    expect(sameRoute({ space: 'career', stop: null }, { space: 'career', stop: null })).toBe(true);
    expect(sameRoute(DRIVE, { space: 'contact' })).toBe(false);
  });
});
