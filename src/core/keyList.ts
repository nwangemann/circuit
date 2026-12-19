/**
 * The key list as data: what the `?` dialog shows. The same rows as the Controls table in
 * docs/world.md, in plain words. `keys` are shown as key caps.
 */
export interface KeyRow {
  keys: readonly string[];
  does: string;
}

export const KEY_LIST: readonly { heading: string; rows: readonly KeyRow[] }[] = [
  {
    heading: 'In Drive',
    rows: [
      { keys: ['W', '↑'], does: 'Accelerate' },
      { keys: ['S', '↓'], does: 'Brake, then reverse' },
      { keys: ['A', 'D', '←', '→'], does: 'Steer' },
      { keys: ['Enter', 'Space'], does: 'Open the place, or the project in focus' },
      { keys: ['R'], does: 'Back to the garage' },
      { keys: ['G'], does: 'Showcase lap' },
      { keys: ['Esc'], does: 'Back to the last place' },
    ],
  },
  {
    heading: 'At a place',
    rows: [
      { keys: ['A', 'D', '←', '→'], does: 'Previous or next stop or project' },
      { keys: ['W', 'S', '↑', '↓'], does: 'Hold to drive away' },
      { keys: ['Esc'], does: 'Up one level, then Drive' },
    ],
  },
  {
    heading: 'Anywhere',
    rows: [
      { keys: ['1', '2', '3', '4'], does: 'Drive, Career, Projects, Contact' },
      { keys: ['O', 'L'], does: 'Open the first or second link shown' },
      { keys: ['M'], does: 'Sound on or off' },
      { keys: ['?'], does: 'Show or hide this list' },
    ],
  },
];
