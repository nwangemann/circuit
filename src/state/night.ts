import { Color } from 'three';
import {
  DAWN,
  NIGHTS,
  NIGHT_EASE,
  dawnLevel,
  dawnLift,
  evenTint,
  nightFor,
  type Night,
} from '../core/nights.ts';
import { PALETTE } from '../core/palette.ts';
import { LAP_ORDER, stopIndex } from './known.ts';
import { prefersReducedMotion } from './motion.ts';
import { currentRoute } from './route.ts';
import { fullyAwake } from './works.ts';

/**
 * The sky the scene shows this frame (`core/nights.ts`): one plain mutable object written by
 * `stepNight` and read by the sky, the lights, the fog and the background. `tint` multiplies the
 * whole lit frame (`scene/Look.tsx`) and the floodlight, evened to a luminance of 1, so each
 * night changes the light on everything; night 7's is white. It starts as night 7.
 */
export const night = {
  stops: [new Color(), new Color(), new Color(), new Color()] as Color[],
  light: new Color(),
  lobes: [new Color(), new Color(), new Color()] as Color[],
  stars: 1,
  tint: new Color(1, 1, 1),
  /** The sky light's multiplier: above 1 during first light. */
  lift: 1,
  fog: new Color(),
  background: new Color(),
};

const target = {
  stops: night.stops.map(() => new Color()),
  light: new Color(),
  lobes: night.lobes.map(() => new Color()),
  stars: 1,
  tint: new Color(1, 1, 1),
};
const even: [number, number, number] = [1, 1, 1];

/** The clock time first light began, or −1. Once a visit: never reset. */
export const first = { at: -1 };
const mixed = {
  stops: night.stops.map(() => new Color()),
  light: new Color(),
  tint: new Color(),
  lobes: night.lobes.map(() => new Color()),
};
const dawnQuery = new URLSearchParams(globalThis.location?.search ?? '').has('dawn');

let started = false;
let clock = Number.NaN;
let forced = Number.NaN;

function forcedNight(): number {
  if (Number.isNaN(forced)) {
    const raw = new URLSearchParams(globalThis.location?.search ?? '').get('night');
    const n = raw === null ? 0 : Number.parseInt(raw, 10);
    forced = n >= 1 && n <= 7 ? n : 0;
  }
  return forced;
}

function targetNight(): Night {
  const forcedIndex = forcedNight();
  if (forcedIndex > 0) return NIGHTS[forcedIndex - 1]!;
  const route = currentRoute();
  if (route.space === 'career') return nightFor(stopIndex(route.stop), LAP_ORDER.length);
  return NIGHTS[6]!;
}

function aim(n: Night): void {
  n.stops.forEach((k, i) => target.stops[i]!.set(PALETTE[k]));
  target.light.set(PALETTE[n.light]);
  n.lobes.forEach((k, i) => target.lobes[i]!.set(PALETTE[k]));
  target.stars = n.stars;
  target.tint.set(PALETTE[n.tint]);
}

function evenOut(c: Color): void {
  even[0] = c.r;
  even[1] = c.g;
  even[2] = c.b;
  evenTint(even);
  c.setRGB(even[0], even[1], even[2]);
}

/**
 * Eases the sky toward the night the route calls for. Safe to call from several components a
 * frame: it works once per clock time stamp, as `stepWorks` does.
 */
export function stepNight(dt: number, time: number): void {
  if (time === clock) return;
  clock = time;
  aim(targetNight());
  if (first.at < 0 && (dawnQuery || fullyAwake())) first.at = time;
  const level = first.at < 0 ? 0 : dawnLevel(time - first.at);
  if (level > 0) {
    DAWN.stops.forEach((k, i) => target.stops[i]!.lerp(mixed.stops[i]!.set(PALETTE[k]), level));
    target.light.lerp(mixed.light.set(PALETTE[DAWN.light]), level);
    DAWN.lobes.forEach((k, i) => target.lobes[i]!.lerp(mixed.lobes[i]!.set(PALETTE[k]), level));
    target.stars += (DAWN.stars - target.stars) * level;
    target.tint.lerp(mixed.tint.set(PALETTE[DAWN.tint]), level);
  }
  evenOut(target.tint);
  const k = started && !prefersReducedMotion() ? 1 - Math.exp((-dt * 3) / NIGHT_EASE) : 1;
  started = true;
  night.stops.forEach((c, i) => c.lerp(target.stops[i]!, k));
  night.light.lerp(target.light, k);
  night.lobes.forEach((c, i) => c.lerp(target.lobes[i]!, k));
  night.stars += (target.stars - night.stars) * k;
  night.tint.lerp(target.tint, k);
  night.lift += (dawnLift(level) - night.lift) * k;
  night.fog.copy(night.stops[1]!);
  night.background.copy(night.stops[2]!);
}
