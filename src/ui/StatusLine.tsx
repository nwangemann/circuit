import { useSyncExternalStore } from 'react';
import { PROJECTS } from '../content/projects.ts';
import { describeRoute, type RouteNames } from '../core/describe.ts';
import { VISIT_ORDER } from '../state/known.ts';
import { currentRoute, subscribeRoute } from '../state/route.ts';

// Stops are counted in the order of the visit: the current role is stop 1.
const NAMES: RouteNames = { stops: VISIT_ORDER, projects: PROJECTS };

/** A visually hidden live line that tells a screen reader where each move arrived. */
export function StatusLine() {
  const route = useSyncExternalStore(subscribeRoute, currentRoute);
  return (
    <p className="visually-hidden" role="status">
      {describeRoute(route, NAMES)}
    </p>
  );
}
