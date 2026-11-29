import { useSyncExternalStore } from 'react';
import { PROJECTS } from '../content/projects.ts';
import { CAREER } from '../content/resume.ts';
import { openLabel, type RouteNames } from '../core/describe.ts';
import { go } from '../state/route.ts';
import { currentZoneRoute, subscribeZone } from '../state/zone.ts';
import { KeyCap } from './KeyCap.tsx';

const NAMES: RouteNames = { stops: CAREER, projects: PROJECTS };

/** Opens the place whose armed box the car is in, as a move from a control (a history entry). */
function openZone(): boolean {
  const route = currentZoneRoute();
  if (!route) return false;
  go(route);
  return true;
}

/**
 * Shows while the car is in a place's box on the Drive route, and names the place: "Open Career".
 * A tap or click opens it; so do `Enter` and `Space` from the page (`useKeys`). Stopping in the
 * box opens it too, without this button (`core/session.ts`).
 */
export function PlaceButton() {
  const route = useSyncExternalStore(subscribeZone, currentZoneRoute);
  if (!route) return null;
  return (
    <button type="button" className="place-button" aria-keyshortcuts="Enter" onClick={openZone}>
      {openLabel(route, NAMES)} <KeyCap>Enter</KeyCap>
    </button>
  );
}
