/**
 * Where the visitor is, as a value and as a link. The address is the single source of truth
 * for navigation: every control (dock, keys, clicks in the scene) changes the route, and the
 * car, the camera and the panels follow the route. Pure: no `window` here, the state module reads the address.
 *
 *   (bare), #/            the landing, the default view: the car on the grid and a title card
 *   #/drive               Drive: driving on the circuit, no panel open
 *   #/career              the garage, the whole timeline
 *   #/career/<stop id>    one stop, shown as a lap
 *   #/projects            the paddock, all six bays
 *   #/projects/<repo>     one bay
 *   #/contact             the control tower
 */
export const SPACES = ['drive', 'career', 'projects', 'contact'] as const;
export type Space = (typeof SPACES)[number];

export type Route =
  | { space: 'landing' }
  | { space: 'drive' }
  | { space: 'career'; stop: string | null }
  | { space: 'projects'; project: string | null }
  | { space: 'contact' };

/** The ids that exist, so a link to something unknown falls back instead of breaking. */
export interface Known {
  /** Career stop ids in lap order: the first role first, the current role last. */
  stops: readonly string[];
  /** Project (repository) names, in gallery order. */
  projects: readonly string[];
}

export const DRIVE: Route = { space: 'drive' };

/** The landing: the first view, with the car on the grid. Its link is the bare address, `#/`. */
export const LANDING: Route = { space: 'landing' };

/** Where a bare address lands, and an unknown one: the landing. */
export function defaultRoute(): Route {
  return LANDING;
}

const match = (ids: readonly string[], raw: string | undefined): string | null => {
  if (!raw) return null;
  const wanted = raw.toLowerCase();
  return ids.find((id) => id.toLowerCase() === wanted) ?? null;
};

/**
 * Reads a `location.hash`. Never throws: a bare or unknown address is the default view
 * (`defaultRoute`), and an unknown stop or project is that space's overview. Case and a
 * trailing slash do not matter.
 */
export function parseRoute(hash: string, known: Known): Route {
  let parts: string[];
  try {
    parts = decodeURIComponent(hash.replace(/^#\/?/, '')).split('/').filter(Boolean);
  } catch {
    return defaultRoute();
  }
  const space = parts[0]?.toLowerCase();
  if (space === 'career') return { space, stop: match(known.stops, parts[1]) };
  if (space === 'projects') return { space, project: match(known.projects, parts[1]) };
  if (space === 'contact') return { space };
  if (space === 'drive') return DRIVE;
  return defaultRoute();
}

/** The canonical link for a route, for example `#/career/hovrtek`. */
export function formatRoute(route: Route): string {
  switch (route.space) {
    case 'landing':
      return '#/';
    case 'drive':
      return '#/drive';
    case 'career':
      return route.stop ? `#/career/${encodeURIComponent(route.stop)}` : '#/career';
    case 'projects':
      return route.project ? `#/projects/${encodeURIComponent(route.project)}` : '#/projects';
    case 'contact':
      return '#/contact';
  }
}

/** The overview of a space: what the dock and the number keys open. */
export function spaceRoute(space: Space): Route {
  if (space === 'career') return { space, stop: null };
  if (space === 'projects') return { space, project: null };
  return { space };
}

/**
 * One level up, for Escape: an item goes to its overview, an overview to Drive, and Drive to the
 * landing, which is the top and stays where it is.
 */
export function parentRoute(route: Route): Route {
  if (route.space === 'career' && route.stop) return { space: 'career', stop: null };
  if (route.space === 'projects' && route.project) return { space: 'projects', project: null };
  if (route.space === 'landing' || route.space === 'drive') return LANDING;
  return DRIVE;
}

/**
 * The next (`dir` 1) or previous (`dir` −1) item, for the arrow keys, scroll and swipe.
 * - Career is a line: it stops at both ends. From the overview, forward opens the first stop
 *   and back opens the latest one.
 * - Projects are a circle: it wraps. From the overview either direction opens the first or
 *   last bay.
 * - The landing, Drive and contact have no items: the route is returned unchanged.
 */
export function stepRoute(route: Route, dir: 1 | -1, known: Known): Route {
  if (route.space === 'career') {
    const ids = known.stops;
    if (ids.length === 0) return route;
    const at = route.stop ? ids.indexOf(route.stop) : -1;
    const next =
      at < 0 ? (dir === 1 ? 0 : ids.length - 1) : Math.min(ids.length - 1, Math.max(0, at + dir));
    return { space: 'career', stop: ids[next] ?? null };
  }
  if (route.space === 'projects') {
    const ids = known.projects;
    if (ids.length === 0) return route;
    const at = route.project ? ids.indexOf(route.project) : -1;
    const next = at < 0 ? (dir === 1 ? 0 : ids.length - 1) : (at + dir + ids.length) % ids.length;
    return { space: 'projects', project: ids[next] ?? null };
  }
  return route;
}

export function sameRoute(a: Route, b: Route): boolean {
  return formatRoute(a) === formatRoute(b);
}
