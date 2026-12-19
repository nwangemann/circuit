import { useSyncExternalStore } from 'react';
import { soundOn, subscribeSound, toggleSound } from '../state/sound.ts';
import { KeyCap } from './KeyCap.tsx';

/** The sound button in the corner: off until the visitor switches it on. */
export function SoundToggle() {
  const on = useSyncExternalStore(subscribeSound, soundOn, soundOn);
  return (
    <button
      type="button"
      className="about-button sound-button"
      aria-pressed={on}
      aria-keyshortcuts="M"
      aria-label="Sound"
      onClick={() => void toggleSound()}
    >
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
        <path d="M2 6h3l4-3v10l-4-3H2z" fill="currentColor" />
        {on ? (
          <path d="M11 5.5a3.5 3.5 0 0 1 0 5" fill="none" stroke="currentColor" strokeWidth="1.4" />
        ) : (
          <path d="M11 6l3 4m0-4l-3 4" fill="none" stroke="currentColor" strokeWidth="1.4" />
        )}
      </svg>
      <span className="sound-label"> Sound </span>
      <KeyCap>M</KeyCap>
    </button>
  );
}
