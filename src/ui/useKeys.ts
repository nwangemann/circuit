import { useEffect } from 'react';
import { actionForKey, type KeyAction } from '../core/keys.ts';
import { parentRoute, stepRoute } from '../core/route.ts';
import { PROJECTS } from '../content/projects.ts';
import { requestReset } from '../state/commands.ts';
import { currentFocus } from '../state/focus.ts';
import { helpOpen, setHelpOpen } from '../state/help.ts';
import { markInput } from '../state/input.ts';
import { KNOWN, entryRoute } from '../state/known.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { currentRoute, go } from '../state/route.ts';
import { toggleSound } from '../state/sound.ts';
import { requestTour, tourState } from '../state/tour.ts';
import { currentZoneRoute } from '../state/zone.ts';
import { keyFocus } from './keyFocus.ts';

/** Does what the keymap asked. Returns whether the key was used. */
function act(action: KeyAction): boolean {
  const route = currentRoute();
  switch (action.kind) {
    case 'step':
      go(stepRoute(route, action.dir, KNOWN));
      return true;
    case 'space':
      go(entryRoute(action.space));
      return true;
    case 'up':
      go(parentRoute(route));
      return true;
    case 'back':
      // Escape in Drive goes up to the landing.
      go(parentRoute(route));
      return true;
    case 'tour':
      if (prefersReducedMotion()) return false;
      requestTour();
      return true;
    case 'reset':
      requestReset();
      return true;
    case 'open': {
      // The place whose box the car is in; or, in the paddock, the project in focus.
      const focused = PROJECTS[currentFocus()];
      const place =
        currentZoneRoute() ??
        (focused ? ({ space: 'projects', project: focused.name } as const) : null);
      if (place) go(place);
      // With no place to open, Space and Enter stay the browser's.
      return place !== null;
    }
    case 'link': {
      // The link on screen that carries this key: in a panel, or on the focus card.
      const link = document.querySelector<HTMLAnchorElement>(`a[data-link-key="${action.index}"]`);
      link?.click();
      return link !== null;
    }
    case 'help':
      setHelpOpen(!helpOpen());
      return true;
    case 'sound':
      void toggleSound();
      return true;
    default:
      // Driving keys are held, not pressed: `useKeyboardInput` tracks them.
      return false;
  }
}

function onPointerDown() {
  markInput('pointer');
}

function onKeyDown(event: KeyboardEvent) {
  markInput('keyboard');
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
  // While the key list is showing, Escape closes it and does nothing else.
  if (helpOpen() && event.code === 'Escape') {
    setHelpOpen(false);
    event.preventDefault();
    return;
  }
  // While the showcase lap is on, Escape ends it and does nothing else.
  if (tourState().on && event.code === 'Escape') {
    requestTour();
    event.preventDefault();
    return;
  }
  const space = currentRoute().space;
  const mode = space === 'drive' ? 'driving' : 'visiting';
  const action = actionForKey(
    event.code,
    mode,
    keyFocus(event.target),
    event.shiftKey,
    space === 'landing',
  );
  // A held key repeats: only driving keys mean anything held, and they are not handled here.
  if (!action || event.repeat) return;
  if (act(action)) event.preventDefault();
}

/**
 * The keyboard controls from the Controls table in docs/world.md, apart from the held driving
 * keys: every key is looked up in the one keymap (`core/keys.ts`) and changes the route, opens
 * the place the car is at, or asks for the car to be put back in the garage.
 */
export function useKeys(): void {
  useEffect(() => {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, []);
}
