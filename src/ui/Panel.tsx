import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { DRIVE, sameRoute, stepRoute, type Route } from '../core/route.ts';
import { lastInputWasKeyboard } from '../state/input.ts';
import { KNOWN } from '../state/known.ts';
import { go } from '../state/route.ts';
import { waitToArrive } from './arrive.ts';
import { KeyCap } from './KeyCap.tsx';

/** After Close from the keyboard, focus goes back to the dock's link for the current space. */
function close() {
  const fromKeyboard = lastInputWasKeyboard();
  go(DRIVE);
  if (!fromKeyboard) return;
  requestAnimationFrame(() => {
    document.querySelector<HTMLElement>('.dock a[aria-current="page"]')?.focus();
  });
}

/**
 * The panel that shows a place's content over the scene: a side panel on a wide window, a
 * bottom sheet otherwise, laid out in `index.css` from the same numbers the camera uses
 * (`PANEL` in `core/layout.ts`), so the camera keeps its subject in the part left free. A small
 * line above the heading, the heading, a body that scrolls, and Previous, Next and Close.
 * Opened from the keyboard, focus moves to its heading. Its buttons show their keys, and a line
 * says how to drive away, so nothing here needs the mouse.
 */
export function Panel({
  route,
  label,
  eyebrow,
  heading,
  compact = false,
  children,
}: {
  /** The route this panel shows; Previous and Next step from it. */
  route: Route;
  /** The panel's accessible name. */
  label: string;
  eyebrow: string;
  heading: string;
  /**
   * A panel with little to show (Contact): no row of buttons at the foot, Close in the top
   * corner, and focus goes to the first link in the body, not the heading.
   */
  compact?: boolean;
  children: ReactNode;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  // Opened from the landing, it fades in as the camera's move to the place ends.
  const [wait] = useState(() => waitToArrive(route.space));
  const body = useRef<HTMLDivElement>(null);
  // The overlay mounts a fresh panel for each route (by key), so this runs once per place.
  useEffect(() => {
    if (!lastInputWasKeyboard()) return;
    const first = compact ? body.current?.querySelector<HTMLElement>('a[href]') : null;
    (first ?? title.current)?.focus();
  }, [compact]);

  const next = stepRoute(route, 1, KNOWN);
  const previous = stepRoute(route, -1, KNOWN);
  const hasItems = route.space === 'career' || route.space === 'projects';
  return (
    <aside
      className={['panel', compact && 'compact', wait !== null && 'arriving']
        .filter(Boolean)
        .join(' ')}
      style={wait === null ? undefined : ({ '--arrive-delay': `${wait}s` } as CSSProperties)}
      aria-label={label}
    >
      <header className="panel-header">
        <p className="panel-eyebrow">{eyebrow}</p>
        <h2 ref={title} tabIndex={-1}>
          {heading}
        </h2>
      </header>
      <div ref={body} className="panel-body">
        {children}
      </div>
      {/* How to leave with the driving keys; not shown on a touch-only screen. */}
      <p className="panel-keys" aria-hidden="true">
        <KeyCap>W</KeyCap> hold to drive away <KeyCap>Esc</KeyCap> up a level
      </p>
      {compact ? (
        // After the body in the page, so Tab reaches the links first; drawn in the top corner.
        <button type="button" className="panel-close corner" onClick={close}>
          Close
        </button>
      ) : (
        <footer className="panel-footer">
          {hasItems && (
            <>
              {/* Career stops at both ends, so at the first or last lap one of these is off. */}
              <button
                type="button"
                aria-keyshortcuts="ArrowLeft"
                disabled={sameRoute(previous, route)}
                onClick={() => go(previous)}
              >
                Previous <KeyCap>←</KeyCap>
              </button>
              <button
                type="button"
                aria-keyshortcuts="ArrowRight"
                disabled={sameRoute(next, route)}
                onClick={() => go(next)}
              >
                Next <KeyCap>→</KeyCap>
              </button>
            </>
          )}
          <button type="button" className="panel-close" onClick={close}>
            Close
          </button>
        </footer>
      )}
    </aside>
  );
}
