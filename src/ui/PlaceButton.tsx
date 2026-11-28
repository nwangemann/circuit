import { useEffect, useSyncExternalStore } from 'react';
import { PROJECTS } from '../content/projects.ts';
import { CAREER } from '../content/resume.ts';
import { openLabel, type RouteNames } from '../core/describe.ts';
import { routeForBox } from '../core/layout.ts';
import { KNOWN } from '../state/known.ts';
import { go } from '../state/route.ts';
import { currentZone, subscribeZone } from '../state/zone.ts';

const NAMES: RouteNames = { stops: CAREER, projects: PROJECTS };

/** Opens the place whose armed box the car is in, as a move from a control (a history entry). */
function openZone(): boolean {
  const route = routeForBox(currentZone(), KNOWN);
  if (!route) return false;
  go(route);
  return true;
}

/**
 * `Enter` and `Space` open the place only while focus is on the page itself or the canvas. Over
 * a focused link or button they belong to that control.
 */
function onKeyDown(event: KeyboardEvent) {
  if (event.code !== 'Enter' && event.code !== 'Space') return;
  if (event.defaultPrevented || event.repeat) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const target = event.target;
  const onPage =
    target === document.body ||
    target === document.documentElement ||
    target instanceof HTMLCanvasElement;
  if (!onPage) return;
  if (openZone()) event.preventDefault();
}

/**
 * Shows while the car is in a place's box on the home route, and names the place: "Open Career".
 * A tap or click opens it; so do `Enter` and `Space` from the page. Stopping in the box opens it
 * too, without this button (`core/session.ts`).
 */
export function PlaceButton() {
  const zone = useSyncExternalStore(subscribeZone, currentZone);
  useEffect(() => {
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  const route = routeForBox(zone, KNOWN);
  if (!route) return null;
  return (
    <button type="button" className="place-button" onClick={openZone}>
      {openLabel(route, NAMES)}
    </button>
  );
}
