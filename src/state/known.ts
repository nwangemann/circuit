import { PROJECTS } from '../content/projects.ts';
import { CAREER } from '../content/resume.ts';
import { spaceRoute, type Known, type Route, type Space } from '../core/route.ts';

/**
 * The career stops as laps, in the order they happened: lap 1 is the first role and the last
 * lap is the current one, the same order as the content (`CAREER`). The visit starts at the end:
 * whatever is shown or focused by default is the most recent, most relevant experience
 * (docs/world.md, "Most recent first"), so Career opens at the last lap and Previous goes back
 * in time.
 */
export const LAP_ORDER = CAREER;

/** The career stops and projects that exist, for reading links and stepping between items. */
export const KNOWN: Known = {
  stops: LAP_ORDER.map((s) => s.id),
  projects: PROJECTS.map((p) => p.name),
};

/** Where a stop comes in the laps, from 0 for the first role; −1 for none. Its lap is this + 1. */
export function stopIndex(id: string | null): number {
  return id ? KNOWN.stops.indexOf(id) : -1;
}

/** Which paddock bay a project is in (0–5); −1 for none. */
export function projectIndex(name: string | null): number {
  return name ? KNOWN.projects.indexOf(name) : -1;
}

/**
 * Where a section opens: what the dock, the number keys, the mini-map, the garage and parking
 * lead to. Career opens at the current role (the last lap), not at its overview, so the most
 * recent position is seen first; the overview is one level up from there (`Esc`).
 */
export function entryRoute(space: Space): Route {
  const current = KNOWN.stops.at(-1);
  if (space === 'career' && current) return { space, stop: current };
  return spaceRoute(space);
}

/** The same for a route: a section's overview becomes where that section opens. */
export function entryFor(route: Route): Route {
  if (route.space === 'career' && route.stop === null) return entryRoute('career');
  return route;
}
