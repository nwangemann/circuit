import { useSyncExternalStore } from 'react';
import { SPACE_LABELS } from '../core/describe.ts';
import { SPACES, formatRoute, spaceRoute } from '../core/route.ts';
import { currentRoute, subscribeRoute } from '../state/route.ts';

/**
 * The four sections, always on screen at the bottom. Plain links to each space's address, so
 * they work before the scene loads and with any input; the route store follows the address.
 */
export function Dock() {
  const route = useSyncExternalStore(subscribeRoute, currentRoute);
  return (
    <nav className={route.space === 'home' ? 'dock' : 'dock beside-panel'} aria-label="Sections">
      {SPACES.map((space) => (
        <a
          key={space}
          href={formatRoute(spaceRoute(space))}
          aria-current={route.space === space ? 'page' : undefined}
        >
          {SPACE_LABELS[space]}
        </a>
      ))}
    </nav>
  );
}
