import { describe, expect, it } from 'vitest';
import { KEY_MAP } from './input.ts';
import { actionForKey, type KeyAction, type KeyFocus, type KeyMode } from './keys.ts';

const kind = (a: KeyAction | null) => a?.kind ?? null;

describe('actionForKey', () => {
  // The Controls table in docs/world.md, row by row: key, while driving, while visiting.
  const TABLE: readonly (readonly [string, string | null, string | null])[] = [
    ['KeyW', 'drive', 'drive'],
    ['ArrowUp', 'drive', 'drive'],
    ['KeyS', 'drive', 'drive'],
    ['ArrowDown', 'drive', 'drive'],
    ['KeyA', 'drive', 'step'],
    ['ArrowLeft', 'drive', 'step'],
    ['KeyD', 'drive', 'step'],
    ['ArrowRight', 'drive', 'step'],
    ['Enter', 'open', null],
    ['Space', 'open', null],
    ['KeyR', 'reset', null],
    ['KeyG', 'tour', null],
    ['Digit1', 'space', 'space'],
    ['Digit4', 'space', 'space'],
    ['Numpad3', 'space', 'space'],
    ['Escape', 'back', 'up'],
    ['KeyH', null, null],
    ['KeyM', 'sound', 'sound'],
    ['KeyO', 'link', 'link'],
    ['KeyL', 'link', 'link'],
    ['KeyQ', null, null],
    ['Tab', null, null],
  ];

  it('follows the controls table from the page', () => {
    for (const [code, driving, visiting] of TABLE) {
      expect(kind(actionForKey(code, 'driving', 'page')), code).toBe(driving);
      expect(kind(actionForKey(code, 'visiting', 'page')), code).toBe(visiting);
    }
  });

  it('steps back with A and the left arrow, forward with D and the right arrow', () => {
    for (const code of ['KeyA', 'ArrowLeft']) {
      expect(actionForKey(code, 'visiting', 'page')).toEqual({ kind: 'step', dir: -1 });
    }
    for (const code of ['KeyD', 'ArrowRight']) {
      expect(actionForKey(code, 'visiting', 'page')).toEqual({ kind: 'step', dir: 1 });
    }
  });

  it('gives a text field every key', () => {
    for (const mode of ['driving', 'visiting'] as KeyMode[]) {
      for (const [code] of TABLE) expect(actionForKey(code, mode, 'text'), code).toBeNull();
      expect(actionForKey('Slash', mode, 'text', true)).toBeNull();
    }
  });

  it('opens a place with Enter or Space only from the page, never over a link or button', () => {
    for (const code of ['Enter', 'Space']) {
      for (const focus of ['control', 'scroller', 'scroller-x'] as KeyFocus[]) {
        expect(actionForKey(code, 'driving', focus)).toBeNull();
      }
    }
  });

  it('leaves the up and down arrows to a panel that scrolls, and keeps the rest', () => {
    for (const mode of ['driving', 'visiting'] as KeyMode[]) {
      for (const code of ['ArrowUp', 'ArrowDown']) {
        expect(actionForKey(code, mode, 'scroller'), code).toBeNull();
      }
      expect(kind(actionForKey('KeyW', mode, 'scroller'))).toBe('drive');
    }
    // The side arrows still step between items from inside a panel.
    expect(kind(actionForKey('ArrowRight', 'visiting', 'scroller'))).toBe('step');
    expect(kind(actionForKey('ArrowLeft', 'visiting', 'scroller'))).toBe('step');
    expect(kind(actionForKey('KeyD', 'visiting', 'scroller'))).toBe('step');
  });

  it('shows the key list on ? (Shift and slash) in both modes', () => {
    expect(kind(actionForKey('Slash', 'driving', 'page', true))).toBe('help');
    expect(kind(actionForKey('Slash', 'visiting', 'control', true))).toBe('help');
    expect(actionForKey('Slash', 'driving', 'page')).toBeNull();
  });

  it('calls every key of the driving map a driving key while driving', () => {
    for (const code of Object.keys(KEY_MAP)) {
      expect(kind(actionForKey(code, 'driving', 'page')), code).toBe('drive');
    }
  });

  it('opens the first link with O and the second with L, in both modes', () => {
    expect(actionForKey('KeyO', 'driving', 'page')).toEqual({ kind: 'link', index: 0 });
    expect(actionForKey('KeyL', 'visiting', 'control')).toEqual({ kind: 'link', index: 1 });
    expect(actionForKey('KeyO', 'visiting', 'text')).toBeNull();
  });

  it('starts the showcase lap with G while driving and on the landing, never in a field', () => {
    expect(kind(actionForKey('KeyG', 'driving', 'page'))).toBe('tour');
    expect(kind(actionForKey('KeyG', 'visiting', 'page', false, true))).toBe('tour');
    expect(kind(actionForKey('KeyG', 'driving', 'text'))).toBeNull();
  });
});
