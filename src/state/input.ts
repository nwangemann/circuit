/**
 * Whether the visitor's latest input was the keyboard. Panels move focus for keyboard users
 * and leave a pointer user's focus alone. `useKeys` keeps it up to date.
 */
let keyboard = false;

export function markInput(kind: 'keyboard' | 'pointer'): void {
  keyboard = kind === 'keyboard';
}

export function lastInputWasKeyboard(): boolean {
  return keyboard;
}
