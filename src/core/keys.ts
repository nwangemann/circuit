import type { Space } from './route.ts';

/**
 * The one keymap (docs/world.md, "Controls"). Every key the site answers to is decided here, by
 * physical key (`KeyboardEvent.code`), so W, A, S, D sit where they should on any layout. The
 * hooks that listen to the keyboard ask this function and act on the answer; none of them reads
 * a key itself.
 */

/** Driving on the Drive route, or visiting a place on any other. */
export type KeyMode = 'driving' | 'visiting';

/**
 * Where the key press landed: the page itself or the canvas, a link, button or other control,
 * something that scrolls up and down (a panel), something that also scrolls sideways, or a
 * field that takes typing.
 */
export type KeyFocus = 'page' | 'control' | 'scroller' | 'scroller-x' | 'text';

export type KeyAction =
  /** A driving key: held keys become the throttle and the steering (`core/input.ts`). */
  | { kind: 'drive' }
  /** The next or previous stop or project. */
  | { kind: 'step'; dir: 1 | -1 }
  /** Open the place whose box the car is in. */
  | { kind: 'open' }
  /** Put the car back in the garage. */
  | { kind: 'reset' }
  /** Start the showcase lap, or end it. */
  | { kind: 'tour' }
  /** Go to a space, as the dock does. */
  | { kind: 'space'; space: Space }
  /** Up one level: an item to its space, a space to Drive. */
  | { kind: 'up' }
  /** Out of Drive, back to the place it was entered from. */
  | { kind: 'back' }
  /** Show or hide the key list. */
  | { kind: 'help' }
  /** Switch the sound on or off. */
  | { kind: 'sound' }
  /**
   * Open a link of what is on screen (a project's repository or live page, a contact link):
   * the first or the second. One deliberate key; nothing opens a link by itself.
   */
  | { kind: 'link'; index: 0 | 1 };

const DRIVE: KeyAction = { kind: 'drive' };
const NEXT: KeyAction = { kind: 'step', dir: 1 };
const PREVIOUS: KeyAction = { kind: 'step', dir: -1 };
const OPEN: KeyAction = { kind: 'open' };
const RESET: KeyAction = { kind: 'reset' };
const TOUR: KeyAction = { kind: 'tour' };
const UP: KeyAction = { kind: 'up' };
const BACK: KeyAction = { kind: 'back' };
const HELP: KeyAction = { kind: 'help' };
const SOUND: KeyAction = { kind: 'sound' };
const FIRST_LINK: KeyAction = { kind: 'link', index: 0 };
const SECOND_LINK: KeyAction = { kind: 'link', index: 1 };

const SPACE_KEYS: Readonly<Record<string, KeyAction>> = {
  Digit1: { kind: 'space', space: 'drive' },
  Digit2: { kind: 'space', space: 'career' },
  Digit3: { kind: 'space', space: 'projects' },
  Digit4: { kind: 'space', space: 'contact' },
  Numpad1: { kind: 'space', space: 'drive' },
  Numpad2: { kind: 'space', space: 'career' },
  Numpad3: { kind: 'space', space: 'projects' },
  Numpad4: { kind: 'space', space: 'contact' },
};

/**
 * What a key does, or `null` when it is not a control here. `shift` is only needed for `?`
 * (Shift and the slash key). The caller leaves out presses with Ctrl, Alt or the command key.
 * Allocates nothing: the answers are shared objects.
 *
 * - `G` starts the showcase lap while driving and on the landing (`landing`).
 * - In a text field every key belongs to the field.
 * - In something that scrolls, the up and down arrows scroll it, and the side arrows too if it
 *   scrolls sideways.
 * - `Enter` and `Space` open a place only from the page or the canvas: on a link or a button
 *   they press it.
 */
export function actionForKey(
  code: string,
  mode: KeyMode,
  focus: KeyFocus,
  shift = false,
  landing = false,
): KeyAction | null {
  if (focus === 'text') return null;
  const driving = mode === 'driving';
  switch (code) {
    case 'ArrowUp':
    case 'ArrowDown':
      return focus === 'scroller' || focus === 'scroller-x' ? null : DRIVE;
    case 'KeyW':
    case 'KeyS':
      return DRIVE;
    case 'ArrowLeft':
      if (focus === 'scroller-x') return null;
      return driving ? DRIVE : PREVIOUS;
    case 'KeyA':
      return driving ? DRIVE : PREVIOUS;
    case 'ArrowRight':
      if (focus === 'scroller-x') return null;
      return driving ? DRIVE : NEXT;
    case 'KeyD':
      return driving ? DRIVE : NEXT;
    case 'Enter':
    case 'Space':
      return driving && focus === 'page' ? OPEN : null;
    case 'KeyR':
      return driving ? RESET : null;
    case 'KeyG':
      return driving || landing ? TOUR : null;
    case 'Escape':
      return driving ? BACK : UP;
    case 'Slash':
      return shift ? HELP : null;
    case 'KeyM':
      return SOUND;
    case 'KeyO':
      return FIRST_LINK;
    case 'KeyL':
      return SECOND_LINK;
    default:
      return SPACE_KEYS[code] ?? null;
  }
}
