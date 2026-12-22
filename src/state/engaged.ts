/**
 * Whether the visitor has started to use the plain resume while the scene loads. The scene
 * takes the page over by itself only from a visitor who has not: one who has scrolled, selected
 * text, pressed a key or moved focus into the resume keeps it until they ask for the
 * scene. Moving the pointer is not using the page. Once true it stays true. A tiny external
 * store, read with `useSyncExternalStore`.
 */
export type Sign = 'scroll' | 'select' | 'key' | 'focus';

/** How far the page may have scrolled, in CSS pixels, and still count as untouched. */
export const SCROLL_SLOP = 8;

let engaged = false;
const listeners = new Set<() => void>();

/**
 * Takes one sign of use: `amount` is the page's scroll offset in pixels for a scroll and the
 * number of characters selected for a selection.
 */
export function note(sign: Sign, amount = 0): void {
  if (engaged) return;
  if (sign === 'scroll' && Math.abs(amount) <= SCROLL_SLOP) return;
  if (sign === 'select' && amount <= 0) return;
  engaged = true;
  for (const l of listeners) l();
}

export function isEngaged(): boolean {
  return engaged;
}

export function subscribeEngaged(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

/** For tests: back to an untouched page. */
export function resetEngaged(): void {
  engaged = false;
}

const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock']);

function onScroll() {
  note('scroll', window.scrollY);
}
function onSelect() {
  note('select', String(document.getSelection() ?? '').length);
}
function onKey(event: KeyboardEvent) {
  if (!MODIFIERS.has(event.key)) note('key');
}
// Only focus inside the resume: the scene's interface moves focus to its own panels.
function onFocus(event: FocusEvent) {
  if (event.target instanceof Element && event.target.closest('.resume')) note('focus');
}

/**
 * Watches the page for signs of use, starting with what happened before the script ran (a page
 * already scrolled, text already selected). Returns the function that stops watching.
 */
export function watchEngagement(): () => void {
  onScroll();
  onSelect();
  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('selectionchange', onSelect);
  window.addEventListener('keydown', onKey);
  window.addEventListener('focusin', onFocus);
  return () => {
    window.removeEventListener('scroll', onScroll);
    document.removeEventListener('selectionchange', onSelect);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('focusin', onFocus);
  };
}
