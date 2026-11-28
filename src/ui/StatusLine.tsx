import { useSyncExternalStore } from 'react';
import { PROJECTS } from '../content/projects.ts';
import { CAREER } from '../content/resume.ts';
import { describeRoute, type RouteNames } from '../core/describe.ts';
import { currentRoute, subscribeRoute } from '../state/route.ts';

const NAMES: RouteNames = { stops: CAREER, projects: PROJECTS };

/** A visually hidden live line that tells a screen reader where each move arrived. */
export function StatusLine() {
  const route = useSyncExternalStore(subscribeRoute, currentRoute);
  return (
    <p className="visually-hidden" role="status">
      {describeRoute(route, NAMES)}
    </p>
  );
}
