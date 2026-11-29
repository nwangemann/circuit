import { useSyncExternalStore } from 'react';
import { SPACE_LABELS } from '../core/describe.ts';
import { SPACES, formatRoute } from '../core/route.ts';
import { entryRoute } from '../state/known.ts';
import { currentRoute, subscribeRoute } from '../state/route.ts';
import { KeyCap } from './KeyCap.tsx';

/**
 * The four sections, always on screen at the bottom: Drive, then the three places. Career opens at the current role
 * (`entryRoute`). Each shows its number key. Plain links to each space's address, so
 * they work before the scene loads and with any input; the route store follows the address.
 */
export function Dock() {
  const route = useSyncExternalStore(subscribeRoute, currentRoute);
  return (
    <nav className={route.space === 'drive' ? 'dock' : 'dock beside-panel'} aria-label="Sections">
      {SPACES.map((space, i) => (
        <a
          key={space}
          href={formatRoute(entryRoute(space))}
          aria-current={route.space === space ? 'page' : undefined}
          aria-keyshortcuts={String(i + 1)}
        >
          {SPACE_LABELS[space]}
          <KeyCap>{String(i + 1)}</KeyCap>
        </a>
      ))}
    </nav>
  );
}
