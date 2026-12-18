import { useSyncExternalStore } from 'react';
import { SPACE_LABELS } from '../core/describe.ts';
import { SPACES, formatRoute } from '../core/route.ts';
import { entryRoute } from '../state/known.ts';
import { setPreview } from '../state/preview.ts';
import { currentRoute, subscribeRoute } from '../state/route.ts';
import { KeyCap } from './KeyCap.tsx';

/** The dock's place on the page: on the landing it is the title card's row of destinations. */
function dockClass(space: string): string {
  if (space === 'landing') return 'dock on-card';
  return space === 'drive' ? 'dock' : 'dock beside-panel';
}

/**
 * The four sections: Drive, then the three places. Career opens at the current role
 * (`entryRoute`). Each shows its number key. Plain links to each space's address, so
 * they work before the scene loads and with any input; the route store follows the address.
 * At the bottom of the screen everywhere but the landing, where the title card holds it, Drive
 * is the primary choice, and pointing at or focusing one previews it (`state/preview.ts`).
 */
export function Dock() {
  const route = useSyncExternalStore(subscribeRoute, currentRoute);
  const landing = route.space === 'landing';
  return (
    <nav className={dockClass(route.space)} aria-label="Sections">
      {SPACES.map((space, i) => (
        <a
          key={space}
          href={formatRoute(entryRoute(space))}
          className={landing && space === 'drive' ? 'primary' : undefined}
          aria-current={route.space === space ? 'page' : undefined}
          aria-keyshortcuts={String(i + 1)}
          {...(landing && {
            onPointerEnter: () => setPreview(space),
            onPointerLeave: () => setPreview(null),
            onFocus: () => setPreview(space),
            onBlur: () => setPreview(null),
          })}
        >
          {SPACE_LABELS[space]}
          <KeyCap>{String(i + 1)}</KeyCap>
        </a>
      ))}
    </nav>
  );
}
