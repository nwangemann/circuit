import type { KeyFocus } from '../core/keys.ts';

/** A field that takes typing, where every key belongs to the field. */
function isTextField(el: HTMLElement): boolean {
  if (el.isContentEditable) return true;
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  if (!(el instanceof HTMLInputElement)) return false;
  return !['button', 'checkbox', 'radio', 'range', 'submit', 'reset'].includes(el.type);
}

/** Whether `el` sits inside something that scrolls, and which way: the arrow keys scroll it. */
function scrollerOf(el: Element | null): 'scroller' | 'scroller-x' | null {
  let found: 'scroller' | null = null;
  for (let node = el; node && node !== document.body; node = node.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(node);
    if (/auto|scroll/.test(overflowX) && node.scrollWidth > node.clientWidth) return 'scroller-x';
    if (/auto|scroll/.test(overflowY) && node.scrollHeight > node.clientHeight) found = 'scroller';
  }
  return found;
}

/**
 * Where a key press landed, for the keymap (`core/keys.ts`): a text field, something that
 * scrolls (up and down only, or sideways too), the page itself (the body or the canvas), or any
 * other control. The one test both
 * keyboard hooks share.
 */
export function keyFocus(target: EventTarget | null): KeyFocus {
  if (!(target instanceof HTMLElement)) return 'page';
  // An open modal dialog (About) holds the keyboard: none of the site's keys act behind it.
  if (target.closest('dialog[open]') || document.querySelector('dialog[open]')) return 'text';
  if (isTextField(target)) return 'text';
  if (target === document.body || target === document.documentElement) return 'page';
  if (target instanceof HTMLCanvasElement) return 'page';
  return scrollerOf(target) ?? 'control';
}
