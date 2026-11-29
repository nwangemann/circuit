import { useEffect, useMemo } from 'react';
import { applyKey, clearInput, createInput, type InputState } from '../core/input.ts';
import { actionForKey } from '../core/keys.ts';
import { currentRoute } from '../state/route.ts';
import { keyFocus } from '../ui/keyFocus.ts';

/**
 * Tracks held driving keys on the window into one `InputState` for the lifetime of the
 * component. Which keys drive is the keymap's answer (`core/keys.ts`). Per-frame code reads the
 * state; nothing here sets React state.
 */
export function useKeyboardInput(): InputState {
  const input = useMemo(() => createInput(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Key-ups always pass, so a key released after focusing a field doesn't stick.
      if (e.type === 'keyup') {
        applyKey(input, e.code, false);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // The keymap says whether this key drives here: on a visit A, D and the side arrows step
      // between items instead, and in a text field or a scrolling panel the keys are theirs.
      const mode = currentRoute().space === 'drive' ? 'driving' : 'visiting';
      if (actionForKey(e.code, mode, keyFocus(e.target))?.kind !== 'drive') return;
      if (applyKey(input, e.code, true)) e.preventDefault();
    };
    const release = () => clearInput(input);
    const onVisibility = () => {
      if (document.hidden) release();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [input]);
  return input;
}
