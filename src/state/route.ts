import { HOME, formatRoute, parseRoute, sameRoute, type Route } from '../core/route.ts';
import { KNOWN } from './known.ts';

/**
 * The current route, mirrored from the address (ADR 4). The address is the source of truth:
 * a link, Back, Forward or an edited address all arrive here through `hashchange`, and `go`
 * writes the address for moves made inside the app. A tiny external store, read with
 * `useSyncExternalStore`; the route object keeps its identity until the route changes.
 */
let route: Route = HOME;
let started = false;
const listeners = new Set<() => void>();

/** Rewrites the address to the canonical link (`#/Career/` → `#/career`) without a history entry. */
function canonicalise() {
  const link = formatRoute(route);
  const { hash } = window.location;
  // A bare address is already home: leave it clean.
  if (hash === link || (hash === '' && route.space === 'home')) return;
  window.history.replaceState(window.history.state, '', link);
}

function onHashChange() {
  const next = parseRoute(window.location.hash, KNOWN);
  if (!sameRoute(next, route)) {
    route = next;
    for (const l of listeners) l();
  }
  canonicalise();
}

function start() {
  if (started) return;
  started = true;
  route = parseRoute(window.location.hash, KNOWN);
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
  const link = formatRoute(next);
  if (options?.replace) window.history.replaceState(window.history.state, '', link);
  else window.history.pushState(window.history.state, '', link);
  for (const l of listeners) l();
}

export function subscribeRoute(onChange: () => void): () => void {
  start();
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}
