import { useSyncExternalStore } from 'react';
import { PROJECTS } from '../content/projects.ts';
import { describeRoute, type RouteNames } from '../core/describe.ts';
import { LAP_ORDER } from '../state/known.ts';
import { currentRoute, subscribeRoute } from '../state/route.ts';
import { subscribeTour, tourState } from '../state/tour.ts';

// Stops are counted in lap order: the current role is the last stop ("stop 7 of 7").
const NAMES: RouteNames = { stops: LAP_ORDER, projects: PROJECTS };

/** A visually hidden live line that tells a screen reader where each move arrived. */
export function StatusLine() {
  const route = useSyncExternalStore(subscribeRoute, currentRoute);
  const touring = useSyncExternalStore(subscribeTour, () => tourState().on);
  return (
    <p className="visually-hidden" role="status">
      {touring ? 'Showcase lap. Press any driving key to take over.' : describeRoute(route, NAMES)}
    </p>
  );
}
