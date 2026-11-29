/** Whether the main pointer is a finger: a touch screen gets the touch wording. */
export const COARSE =
  typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches ?? false);
