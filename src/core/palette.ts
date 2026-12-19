/**
 * Every colour in the world and the interface, in one place. The scene is blue hour: a teal
 * band at the horizon under a deep blue sky, dark ground, and lit things as the bright accents.
 * Hex strings, so both three.js (`new Color(hex)`) and CSS can use them.
 */
export const PALETTE = {
  /** Sky gradient, from the horizon up, and the glow behind the name sign. */
  skyHorizon: '#2bb7c4',
  skyLow: '#1c5d99',
  skyMid: '#16306e',
  skyHigh: '#0a0f2c',
  /** The light the sky casts on the ground. */
  skyLight: '#9fb4ff',
  star: '#eef4ff',
  /** The afterglow: the last light low toward the name sign, and the cloud it catches. */
  skyEmber: '#ffb24a',
  skyRose: '#ff4f8b',
  skyViolet: '#6a3fd0',
  cloudLit: '#ff8f7a',
  cloudDark: '#141a44',

  /** Ground. */
  grass: '#1f5d4a',
  grassLit: '#2f8a66',
  grassDark: '#143d33',
  /** Dust thrown up from the grass. */
  dust: '#8fae8a',
  tarmac: '#262a38',
  floor: '#3a4054',
  kerbRed: '#ff4d5e',
  kerbWhite: '#f4f6fb',

  /** The car. */
  tyre: '#14161f',
  livery: '#19d3c5',
  liveryAccent: '#ff4fa3',
  helmet: '#ffd166',
  /** The other car's body and its trim (its helmet is `kerbWhite`). */
  otherLivery: '#ff8a3d',
  otherAccent: '#6a3fd0',
  /** The three other AI cars' bodies and trim, chosen to stay apart from the two above. */
  liveryYellow: '#f5f000',
  liveryPlum: '#4a1450',
  liveryViolet: '#7c2cff',
  liveryChartreuse: '#ccff33',
  liveryMagenta: '#e01890',
  liveryGold: '#ffc23a',
  carDark: '#1a1d2b',
  brake: '#ff2e3d',

  /** Buildings, lamps and the name sign. */
  garageWall: '#c9d2e8',
  garageInner: '#1b2242',
  glass: '#8fe9ff',
  lampOn: '#ffe08a',
  lampOff: '#3a3f55',
  signWarm: '#fff3cf',
  signCool: '#7ff2e3',

  /** Interface: panels and text over the scene. Text on panel passes WCAG AA. */
  panel: '#0e1226',
  panelEdge: '#2c3560',
  text: '#eef2ff',
  textMuted: '#a9b2d6',
  accent: '#19d3c5',
} as const;

export type PaletteKey = keyof typeof PALETTE;

const channel = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** Relative luminance of a `#rrggbb` colour (WCAG 2). */
export function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return (
    0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  );
}

/** WCAG contrast ratio between two `#rrggbb` colours, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
