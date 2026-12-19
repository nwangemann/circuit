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
  /** Night 7's tint of the whole lit scene: none (`core/nights.ts`). */
  skyTint: '#ffffff',
  star: '#eef4ff',
  /** The afterglow: the last light low toward the name sign, and the cloud it catches. */
  skyEmber: '#ffb24a',
  skyRose: '#ff4f8b',
  skyViolet: '#6a3fd0',
  cloudLit: '#ff8f7a',
  cloudDark: '#141a44',

  /** The other six skies (src/core/nights.ts); night 7 is the sky above, and `dawn` is the morning. */
  night1Horizon: '#ffc76e',
  night1Low: '#e8935a',
  night1Mid: '#6f7fb5',
  night1High: '#232f63',
  night1Light: '#ffdcb0',
  night1LobeA: '#ff9f5a',
  night1LobeB: '#ffc24d',
  night1Tint: '#ffd8a8',
  night1LobeC: '#fff1c2',
  night2Horizon: '#ffb07a',
  night2Low: '#d9788a',
  night2Mid: '#5a5fa6',
  night2High: '#1c2557',
  night2Light: '#ffcdb8',
  night2LobeA: '#ff7f6a',
  night2LobeB: '#ff9a6b',
  night2Tint: '#ffc8b4',
  night2LobeC: '#ffd9a0',
  night3Horizon: '#ff8fa0',
  night3Low: '#b85a9c',
  night3Mid: '#473f93',
  night3High: '#161d4c',
  night3Light: '#f2b8d8',
  night3LobeA: '#d05ac0',
  night3LobeB: '#ff5f8f',
  night3Tint: '#ffc0d8',
  night3LobeC: '#ffb07a',
  night4Horizon: '#cc58cc',
  night4Low: '#7a3cb0',
  night4Mid: '#332f85',
  night4High: '#111642',
  night4Light: '#d0a8f0',
  night4LobeA: '#8a48d8',
  night4LobeB: '#ff4f9f',
  night4Tint: '#f0bcf4',
  night4LobeC: '#ff9a66',
  night5Horizon: '#9a78d8',
  night5Low: '#5648a8',
  night5Mid: '#232a78',
  night5High: '#0d123a',
  night5Light: '#b8a8ff',
  night5LobeA: '#6a3fd0',
  night5LobeB: '#d04fb0',
  night5Tint: '#d4c4ff',
  night5LobeC: '#ff8f5a',
  night6Horizon: '#5a9ad0',
  night6Low: '#2f52a0',
  night6Mid: '#1a2c72',
  night6High: '#0b1032',
  night6Light: '#a8b0ff',
  night6LobeA: '#6a3fd0',
  night6LobeB: '#ff4f8b',
  night6Tint: '#bcdcf4',
  night6LobeC: '#ffa050',
  dawnHorizon: '#ffe2a8',
  dawnLow: '#f0a0a0',
  dawnMid: '#5870b8',
  dawnHigh: '#1a2860',
  dawnLight: '#ffe6c8',
  dawnLobeA: '#ff9fb0',
  dawnLobeB: '#ffc890',
  dawnTint: '#ffe4c0',
  dawnLobeC: '#fff4d0',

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
