import { useEffect } from 'react';
import { HOME, parentRoute, spaceRoute, stepRoute, type Route, type Space } from '../core/route.ts';
import { KNOWN } from '../state/known.ts';
import { currentRoute, go } from '../state/route.ts';

const NUMBER_KEYS: Record<string, Space> = { 1: 'home', 2: 'career', 3: 'projects', 4: 'contact' };

/** A field that takes typing, where every key belongs to the field. */
function isTextField(el: Element | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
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

/** The route a key press asks for, or `null` when the key is not a control. */
function routeForKey(event: KeyboardEvent, route: Route): Route | null {
  const space = NUMBER_KEYS[event.key];
  if (space) return spaceRoute(space);
  const arrow = event.key === 'ArrowRight' || event.key === 'ArrowLeft';
  if (arrow && inScroller(event.target as Element | null)) return null;
  switch (event.key.toLowerCase()) {
    case 'arrowright':
    case 'd':
      return stepRoute(route, 1, KNOWN);
    case 'arrowleft':
    case 'a':
      return stepRoute(route, -1, KNOWN);
    case 'escape':
      return parentRoute(route);
    case 'h':
      return HOME;
    default:
      return null;
  }
}

function onKeyDown(event: KeyboardEvent) {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
  if (isTextField(event.target as Element | null)) return;
  const next = routeForKey(event, currentRoute());
  if (!next) return;
  event.preventDefault();
  go(next);
}

/** The keyboard controls from the Controls table in docs/world.md. Every key changes the route. */
export function useKeys(): void {
  useEffect(() => {
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
