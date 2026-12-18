import { defaultRoute, formatRoute, parseRoute, sameRoute, type Route } from '../core/route.ts';
import { KNOWN } from './known.ts';
import { LANDING_ON } from './look.ts';

/**
 * The current route, mirrored from the address (ADR 4). The address is the source of truth:
 * a link, Back, Forward or an edited address all arrive here through `hashchange`, and `go`
 * writes the address for moves made inside the app. A tiny external store, read with
 * `useSyncExternalStore`; the route object keeps its identity until the route changes.
 */
let route: Route = defaultRoute(KNOWN, LANDING_ON);
/** The last place open before Drive, where Escape in Drive returns. */
let place: Route = route;
let started = false;
const listeners = new Set<() => void>();

/** Rewrites the address to the canonical link (`#/Career/` → `#/career`) without a history entry. */
function canonicalise() {
  const link = formatRoute(route);
  const { hash } = window.location;
  // A bare address is already the default view: leave it clean.
  if (hash === link || (hash === '' && sameRoute(route, defaultRoute(KNOWN, LANDING_ON)))) return;
  window.history.replaceState(window.history.state, '', link);
}

/** Remembers a place as the one to come back to from Drive. */
function remember(next: Route) {
  if (next.space !== 'drive' && next.space !== 'landing') place = next;
}

function onHashChange() {
  const next = parseRoute(window.location.hash, KNOWN, LANDING_ON);
  if (!sameRoute(next, route)) {
    route = next;
    remember(next);
    for (const l of listeners) l();
  }
  canonicalise();
}

function start() {
  if (started) return;
  started = true;
  route = parseRoute(window.location.hash, KNOWN, LANDING_ON);
  remember(route);
  canonicalise();
  window.addEventListener('hashchange', onHashChange);
}

export function currentRoute(): Route {
  start();
  return route;
}

/**
 * Moves to `next` and points the address at it. A move from a control (dock, keys, a click) is a
 * new history entry. A move the car makes (parking to open, driving away) passes `replace`, so
 * a few minutes of driving do not pile entries up behind Back (ADR 4).
 */
export function go(next: Route, options?: { replace?: boolean }): void {
  start();
  if (sameRoute(next, route)) return;
  route = next;
  remember(next);
  const link = formatRoute(next);
  if (options?.replace) window.history.replaceState(window.history.state, '', link);
  else window.history.pushState(window.history.state, '', link);
  for (const l of listeners) l();
}

/**
 * The place Escape in Drive goes back to: the last one open before it, or the default view when
 * the visit started in Drive.
 */
export function lastPlace(): Route {
  start();
  return place;
}

export function subscribeRoute(onChange: () => void): () => void {
  start();
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}
