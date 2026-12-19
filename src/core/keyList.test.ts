import { describe, expect, it } from 'vitest';
import { KEY_LIST } from './keyList.ts';
import { actionForKey, type KeyMode } from './keys.ts';

/** The physical key behind each key cap in the list. */
const CODE: Record<string, string> = {
  W: 'KeyW',
  A: 'KeyA',
  S: 'KeyS',
  D: 'KeyD',
  R: 'KeyR',
  G: 'KeyG',
  M: 'KeyM',
  O: 'KeyO',
  L: 'KeyL',
  '↑': 'ArrowUp',
  '↓': 'ArrowDown',
  '←': 'ArrowLeft',
  '→': 'ArrowRight',
  Enter: 'Enter',
  Space: 'Space',
  Esc: 'Escape',
  '1': 'Digit1',
  '2': 'Digit2',
  '3': 'Digit3',
  '4': 'Digit4',
  '?': 'Slash',
};

describe('the key list', () => {
  it('lists only keys the keymap answers to, in the mode it lists them under', () => {
    for (const group of KEY_LIST) {
      const modes: KeyMode[] =
        group.heading === 'In Drive'
          ? ['driving']
          : group.heading === 'At a place'
            ? ['visiting']
            : ['driving', 'visiting'];
      for (const row of group.rows) {
        for (const key of row.keys) {
          const code = CODE[key];
          expect(code, key).toBeDefined();
          for (const mode of modes) {
            expect(actionForKey(code!, mode, 'page', key === '?'), `${key} ${mode}`).not.toBeNull();
          }
        }
      }
    }
  });

  it('says what each row does, in a few plain words', () => {
    for (const group of KEY_LIST) {
      for (const row of group.rows) {
        expect(row.does.length).toBeGreaterThan(3);
        expect(row.does.length).toBeLessThan(48);
      }
    }
  });
});
