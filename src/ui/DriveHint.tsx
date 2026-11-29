import { COARSE } from './Hint.tsx';
import { KeyCap } from './KeyCap.tsx';

/**
 * The one line that says how Drive works, small, in the top left corner while driving. A touch
 * screen gets the touch wording; the key list (`?`) has the rest.
 */
export function DriveHint() {
  return (
    <p className="drive-hint">
      {COARSE ? (
        'Drag to drive. Pick a section below to stop.'
      ) : (
        <>
          <span className="visually-hidden">
            Drive with W, A, S and D or the arrows. R goes back to the garage, Escape back to the
            last place, and the question mark lists the keys.
          </span>
          <span aria-hidden="true">
            <KeyCap>W</KeyCap>
            <KeyCap>A</KeyCap>
            <KeyCap>S</KeyCap>
            <KeyCap>D</KeyCap> drive
          </span>
          <span className="drive-hint-extra" aria-hidden="true">
            <KeyCap>R</KeyCap> garage
          </span>
          <span className="drive-hint-extra" aria-hidden="true">
            <KeyCap>Esc</KeyCap> back
          </span>
          <span aria-hidden="true">
            <KeyCap>?</KeyCap> keys
          </span>
        </>
      )}
    </p>
  );
}
