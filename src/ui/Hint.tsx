/** Whether the main pointer is a finger: a touch screen gets the touch wording. */
const COARSE =
  typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches ?? false);

/**
 * The one line that says what to do first, under the summary in the title block. It goes with
 * the rest of the block on the first input.
 */
export function Hint() {
  return (
    <p className="title-hint">
      {COARSE
        ? 'Drag to drive out, or pick a section below.'
        : 'Drive out with the arrow keys, or pick a section below.'}
    </p>
  );
}
