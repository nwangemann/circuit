import { describe, expect, it } from 'vitest';
import { CAREER } from '../content/resume.ts';
import { parentRoute, stepRoute, type Route } from '../core/route.ts';
import { KNOWN, LAP_ORDER, entryFor, entryRoute, stopIndex } from './known.ts';

const current = CAREER.at(-1)!;
const oldest = CAREER[0]!;
const at = (id: string): Route => ({ space: 'career', stop: id });

describe('the order of the career laps', () => {
  it('runs from the first role to the current one', () => {
    expect(LAP_ORDER[0]).toBe(oldest);
    expect(LAP_ORDER.at(-1)).toBe(current);
    expect(current.end).toBeNull();
    expect(KNOWN.stops).toEqual(CAREER.map((s) => s.id));
  });

  it('leaves the content oldest first', () => {
    for (let i = 1; i < CAREER.length; i++) {
      expect(CAREER[i]!.start >= CAREER[i - 1]!.start).toBe(true);
    }
  });

  it('numbers the laps in time: the first role is lap 1, the current role the last', () => {
    expect(stopIndex(oldest.id)).toBe(0);
    expect(stopIndex(current.id)).toBe(CAREER.length - 1);
    expect(stopIndex(null)).toBe(-1);
    expect(stopIndex('nowhere')).toBe(-1);
  });

  it('opens Career at the current role, and the other sections at their overview', () => {
    expect(entryRoute('career')).toEqual({ space: 'career', stop: current.id });
    expect(entryRoute('projects')).toEqual({ space: 'projects', project: null });
    expect(entryRoute('drive')).toEqual({ space: 'drive' });
    expect(entryRoute('contact')).toEqual({ space: 'contact' });
    expect(entryFor({ space: 'career', stop: null })).toEqual(at(current.id));
    expect(entryFor(at(oldest.id))).toEqual(at(oldest.id));
    expect(entryFor({ space: 'projects', project: null })).toEqual({
      space: 'projects',
      project: null,
    });
  });

  it('steps back in time from where Career opens, and stops at both ends', () => {
    expect(stepRoute(entryRoute('career'), -1, KNOWN)).toEqual(at(CAREER.at(-2)!.id));
    expect(stepRoute(entryRoute('career'), 1, KNOWN)).toEqual(at(current.id));
    expect(stepRoute(at(oldest.id), -1, KNOWN)).toEqual(at(oldest.id));
    expect(stepRoute(at(oldest.id), 1, KNOWN)).toEqual(at(CAREER[1]!.id));
    // From the overview, Next opens lap 1 and Previous the last lap; one level up from a stop is the overview.
    expect(stepRoute({ space: 'career', stop: null }, 1, KNOWN)).toEqual(at(oldest.id));
    expect(stepRoute({ space: 'career', stop: null }, -1, KNOWN)).toEqual(at(current.id));
    expect(parentRoute(entryRoute('career'))).toEqual({ space: 'career', stop: null });
  });
});
