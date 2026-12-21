import { describe, expect, it } from 'vitest';
import {
  DRIVE,
  LANDING,
  defaultRoute,
  formatRoute,
  parentRoute,
  parseRoute,
  stepRoute,
  type Known,
  type Route,
} from './route.ts';

const known: Known = {
  stops: ['origins', 'hovrtek', 'lead'],
  projects: ['solar', 'fore', 'Soundscape'],
};

describe('parseRoute', () => {
  it('reads every kind of link', () => {
    // A bare address is the default view: the landing.
    expect(parseRoute('', known)).toBe(LANDING);
    expect(parseRoute('#/', known)).toBe(LANDING);
    expect(parseRoute('#/drive', known)).toEqual(DRIVE);
    expect(parseRoute('#/Drive/', known)).toEqual(DRIVE);
    expect(parseRoute('#/career', known)).toEqual({ space: 'career', stop: null });
    expect(parseRoute('#/career/hovrtek', known)).toEqual({ space: 'career', stop: 'hovrtek' });
    expect(parseRoute('#/projects/fore', known)).toEqual({ space: 'projects', project: 'fore' });
    expect(parseRoute('#/contact', known)).toEqual({ space: 'contact' });
  });

  it('ignores case and a trailing slash, and returns the canonical id', () => {
    expect(parseRoute('#/Career/HOVRTEK/', known)).toEqual({ space: 'career', stop: 'hovrtek' });
    expect(parseRoute('#projects/soundscape', known)).toEqual({
      space: 'projects',
      project: 'Soundscape',
    });
  });

  it('falls back instead of failing', () => {
    expect(parseRoute('#/saloon', known)).toEqual(defaultRoute());
    expect(parseRoute('#/career/nowhere', known)).toEqual({ space: 'career', stop: null });
    expect(parseRoute('#/%E0%A4%A', known)).toEqual(defaultRoute());
  });
});

describe('the landing', () => {
  it('is the top: Escape goes place, Drive, landing, and stays there', () => {
    expect(parentRoute({ space: 'career', stop: 'lead' })).toEqual({
      space: 'career',
      stop: null,
    });
    expect(parentRoute({ space: 'contact' })).toEqual(DRIVE);
    expect(parentRoute(DRIVE)).toBe(LANDING);
    expect(parentRoute(LANDING)).toBe(LANDING);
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
  it('goes up one level at a time', () => {
    expect(parentRoute({ space: 'career', stop: 'lead' })).toEqual({ space: 'career', stop: null });
    expect(parentRoute({ space: 'projects', project: null })).toEqual(DRIVE);
    expect(parentRoute({ space: 'contact' })).toEqual(DRIVE);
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
    const last: Route = { space: 'projects', project: 'Soundscape' };
    expect(stepRoute(last, 1, known)).toEqual({ space: 'projects', project: 'solar' });
    expect(stepRoute({ space: 'projects', project: 'solar' }, -1, known)).toEqual(last);
    expect(stepRoute({ space: 'projects', project: null }, 1, known)).toEqual({
      space: 'projects',
      project: 'solar',
    });
  });
});
