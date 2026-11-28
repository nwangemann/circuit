import type { KeyFocus } from '../core/keys.ts';

/** A field that takes typing, where every key belongs to the field. */
function isTextField(el: HTMLElement): boolean {
  if (el.isContentEditable) return true;
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  if (!(el instanceof HTMLInputElement)) return false;
  return !['button', 'checkbox', 'radio', 'range', 'submit', 'reset'].includes(el.type);
}

/** Whether `el` sits inside something that scrolls, where the arrow keys scroll it. */
function inScroller(el: Element | null): boolean {
  for (let node = el; node && node !== document.body; node = node.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(node);
    const scrollsY = /auto|scroll/.test(overflowY) && node.scrollHeight > node.clientHeight;
    const scrollsX = /auto|scroll/.test(overflowX) && node.scrollWidth > node.clientWidth;
    if (scrollsY || scrollsX) return true;
  }
  return false;
}

/**
 * Where a key press landed, for the keymap (`core/keys.ts`): a text field, something that
 * scrolls, the page itself (the body or the canvas), or any other control. The one test both
 * keyboard hooks share.
 */
export function keyFocus(target: EventTarget | null): KeyFocus {
  if (!(target instanceof HTMLElement)) return 'page';
  if (isTextField(target)) return 'text';
  if (target === document.body || target === document.documentElement) return 'page';
  if (target instanceof HTMLCanvasElement) return 'page';
  return inScroller(target) ? 'scroller' : 'control';
}
