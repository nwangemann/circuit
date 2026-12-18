import { useSyncExternalStore } from 'react';
import { SPACE_LABELS } from '../core/describe.ts';
import { SPACES, formatRoute } from '../core/route.ts';
import { canReplay, requestReplay, subscribeReplay } from '../state/commands.ts';
import { entryRoute } from '../state/known.ts';
import { prefersReducedMotion } from '../state/motion.ts';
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
 * Last, once the scene is there and motion is allowed, Showcase plays the opening show again
 * from any route and leaves the car on the grid; on a narrow window it shows only its icon.
 */
export function Dock() {
  const route = useSyncExternalStore(subscribeRoute, currentRoute);
  const landing = route.space === 'landing';
  const replayable = useSyncExternalStore(subscribeReplay, canReplay) && !prefersReducedMotion();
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
      {replayable && (
        <button
          type="button"
          className="dock-show"
          aria-label="Showcase"
          title="Play the opening show again"
          onClick={requestReplay}
        >
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden focusable="false">
            <path d="M4 2.5v11l9.5-5.5z" fill="currentColor" />
          </svg>
          <span className="dock-show-label">Showcase</span>
        </button>
      )}
    </nav>
  );
}
