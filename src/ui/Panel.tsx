import { useEffect, useRef, type ReactNode } from 'react';
import { HOME, stepRoute, type Route } from '../core/route.ts';
import { lastInputWasKeyboard } from '../state/input.ts';
import { KNOWN } from '../state/known.ts';
import { go } from '../state/route.ts';

/** After Close from the keyboard, focus goes back to the dock's link for the current space. */
function close() {
  const fromKeyboard = lastInputWasKeyboard();
  go(HOME);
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
 * Opened from the keyboard, focus moves to its heading.
 */
export function Panel({
  route,
  label,
  eyebrow,
  heading,
  children,
}: {
  /** The route this panel shows; Previous and Next step from it. */
  route: Route;
  /** The panel's accessible name. */
  label: string;
  eyebrow: string;
  heading: string;
  children: ReactNode;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  // The overlay mounts a fresh panel for each route (by key), so this runs once per place.
  useEffect(() => {
    if (lastInputWasKeyboard()) title.current?.focus();
  }, []);

  const next = stepRoute(route, 1, KNOWN);
  const previous = stepRoute(route, -1, KNOWN);
  const hasItems = route.space === 'career' || route.space === 'projects';
  return (
    <aside className="panel" aria-label={label}>
      <header className="panel-header">
        <p className="panel-eyebrow">{eyebrow}</p>
        <h2 ref={title} tabIndex={-1}>
          {heading}
        </h2>
      </header>
      <div className="panel-body">{children}</div>
      <footer className="panel-footer">
        {hasItems && (
          <>
            <button type="button" onClick={() => go(previous)}>
              Previous
            </button>
            <button type="button" onClick={() => go(next)}>
              Next
            </button>
          </>
        )}
        <button type="button" className="panel-close" onClick={close}>
          Close
        </button>
      </footer>
    </aside>
  );
}
