/**
 * The visitor's reduced-motion setting, read live: the media query list is kept, so a change in
 * the system settings applies from the next trip or frame without a reload.
 */
const query =
  typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : null;

export function prefersReducedMotion(): boolean {
  return query?.matches ?? false;
}
