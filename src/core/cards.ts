/**
 * The grandstand's card display: the crowd's five rows of 80 seats turn cards as the car passes,
 * and together they show a few characters. `pixel` and `gap` are in seats, `lead` in metres,
 * `hold` and `lapSeconds` in seconds.
 */
export const CARDS = {
  rows: 5,
  perRow: 80,
  pixel: 2,
  gap: 1,
  hold: 3,
  lapSeconds: 4,
  lead: 6,
} as const;

const FACE_COLS = 5;

/** Hand-made 5 × 5 faces: the sign's 5 × 7 glyphs lose their middle rows when squeezed. */
const FACES: Readonly<Record<string, readonly string[]>> = {
  A: ['.###.', '#...#', '#####', '#...#', '#...#'],
  B: ['####.', '#...#', '####.', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '####.', '#....', '#####'],
  F: ['#####', '#....', '####.', '#....', '#....'],
  G: ['.####', '#....', '#..##', '#...#', '.###.'],
  H: ['#...#', '#...#', '#####', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '#####'],
  J: ['..###', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '###..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '####.', '#....', '#....'],
  Q: ['.###.', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '####.', '#..#.', '#...#'],
  S: ['.####', '#....', '.###.', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  Y: ['#...#', '.#.#.', '..#..', '..#..', '..#..'],
  Z: ['#####', '...#.', '..#..', '.#...', '#####'],
  '0': ['.###.', '#..##', '#.#.#', '##..#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '..##.', '.#...', '#####'],
  '3': ['####.', '....#', '.###.', '....#', '####.'],
  '4': ['#..#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '####.'],
  '6': ['.###.', '#....', '####.', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '..#..'],
  '8': ['.###.', '#...#', '.###.', '#...#', '.###.'],
  '9': ['.###.', '#...#', '.####', '....#', '.###.'],
};

/** A character's 5 × 5 pattern (`#` lit); a character with no face is blank. */
export function face(char: string): readonly string[] {
  return FACES[char.toUpperCase()] ?? BLANK;
}

const BLANK = ['.....', '.....', '.....', '.....', '.....'] as const;

/**
 * The lit seats for up to six characters, centred in the row. Index `row × perRow + seat`, row 0
 * the lowest tier (the front, as the seats are numbered). The stand is seen from the track, looking toward −X, so text reads toward −Z and the
 * first character sits at the highest seat index.
 */
export function picture(text: string): Uint8Array {
  const chars = [...text].slice(0, 6);
  const pic = new Uint8Array(CARDS.rows * CARDS.perRow);
  const width =
    chars.length * FACE_COLS * CARDS.pixel +
    Math.max(0, chars.length - 1) * CARDS.gap * CARDS.pixel;
  const start = Math.floor((CARDS.perRow - width) / 2);
  chars.forEach((char, n) => {
    const pattern = face(char);
    const left = start + n * (FACE_COLS + CARDS.gap) * CARDS.pixel;
    for (let row = 0; row < CARDS.rows; row++) {
      for (let c = 0; c < FACE_COLS; c++) {
        if (pattern[row]![c] !== '#') continue;
        for (let p = 0; p < CARDS.pixel; p++) {
          const reading = left + c * CARDS.pixel + p;
          pic[(CARDS.rows - 1 - row) * CARDS.perRow + (CARDS.perRow - 1 - reading)] = 1;
        }
      }
    }
  });
  return pic;
}

export function cardLit(pic: Uint8Array, row: number, seat: number): boolean {
  return pic[row * CARDS.perRow + seat] === 1;
}
