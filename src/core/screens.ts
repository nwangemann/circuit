import type { Route } from './route.ts';
import { TRACK, poseAt, trackLength } from './track.ts';

/**
 * What the garage's five screens show for a route, as data (docs/world.md, "The garage"). Real
 * content only: every word and number comes from `src/content` through `ScreenSource`.
 * `scene/screenTexture.ts` draws it.
 */

/** The content the screens draw from; the scene fills it from `src/content`. */
export interface ScreenSource {
  /** `PROFILE.title`. */
  title: string;
  /**
   * The career stops in lap order: the first role first, the current role last.
   * `range` is `formatRange(stop)`.
   */
  stops: readonly {
    id: string;
    role: string;
    organization: string;
    start: string;
    range: string;
  }[];
  /** The whole career's span, first start to last end, as `formatRange` gives it. */
  span: string;
  /** Every skill name, in the order of `SKILLS`. */
  skills: readonly string[];
  /** The projects in bay order. */
  projects: readonly { name: string; title: string }[];
}

export interface ScreensContent {
  /** The wide screen under the name: one to three lines, the first the largest. */
  center: string[];
  /** One tick per stop with its start year; `lit` up to the open stop. */
  career: { heading: string; ticks: { year: string; lit: boolean }[] };
  /** Which of the lap markers are lit (the outline itself never changes: `lapChart`). */
  laps: { lit: boolean[] };
  skills: { heading: string; names: string[] };
  projects: { heading: string; titles: { text: string; lit: boolean }[] };
  /** How many of the start lamps are lit, from the first. */
  lamps: number;
}

/** How many skills the skills screen shows at once. */
export const SKILLS_SHOWN = 6;

/**
 * The screens for a route. `page` moves the skills on one line at a time (0 under reduced
 * motion). At a career stop the center screen names the lap and everything that counts laps
 * lights up to it (the last lap is the current role); anywhere else all seven are lit and the center
 * screen carries the title and the current role's organization and dates, or at the career
 * overview the career's span.
 */
export function screensFor(route: Route, source: ScreenSource, page = 0): ScreensContent {
  const count = source.stops.length;
  const at =
    route.space === 'career' && route.stop
      ? source.stops.findIndex((s) => s.id === route.stop)
      : -1;
  const stop = source.stops[at];
  const reached = stop ? at + 1 : count;

  let center: string[];
  if (stop) center = [`Lap ${at + 1} of ${count}`, stop.organization, stop.range];
  else if (route.space === 'career') center = ['Career', source.span];
  else {
    // Most recent first: away from Career the screen names the current role, the last lap.
    const now = source.stops.at(-1);
    center = now ? [source.title, `${now.organization} · ${now.range}`] : [source.title];
  }

  const n = source.skills.length;
  const names = Array.from(
    { length: Math.min(SKILLS_SHOWN, n) },
    (_, i) => source.skills[(((page + i) % n) + n) % n]!,
  );
  const open = route.space === 'projects' ? route.project : null;

  return {
    center,
    career: {
      heading: 'Career',
      ticks: source.stops.map((s, i) => ({ year: s.start.slice(0, 4), lit: i < reached })),
    },
    laps: { lit: source.stops.map((_, i) => i < reached) },
    skills: { heading: 'Skills', names },
    projects: {
      heading: 'Projects',
      titles: source.projects.map((p) => ({
        text: p.title,
        lit: open === null || open === p.name,
      })),
    },
    lamps: reached,
  };
}

/** The circuit's outline and its lap markers, fitted to a unit square with y downward. */
export interface LapChart {
  /** The outline as x, y pairs from 0 to 1, a closed loop (the last point joins the first). */
  outline: number[];
  /** One marker per lap, as x, y pairs. */
  markers: number[];
}

/**
 * The outline of the circuit (every `every`th sample of `TRACK`) and `laps` markers spaced
 * evenly round it, at `poseAt((i + 0.5) / laps · trackLength)`: where the lap boards stand. Both
 * are scaled together to fit a unit square, keeping the circuit's proportions, centered; x is
 * the world's x and y the world's z, so it reads as the map does (−Z at the top).
 */
export function lapChart(laps: number, every = 6): LapChart {
  const { count, xz } = TRACK;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < count; i++) {
    minX = Math.min(minX, xz[i * 2]!);
    maxX = Math.max(maxX, xz[i * 2]!);
    minZ = Math.min(minZ, xz[i * 2 + 1]!);
    maxZ = Math.max(maxZ, xz[i * 2 + 1]!);
  }
  const size = Math.max(maxX - minX, maxZ - minZ);
  const offX = (size - (maxX - minX)) / 2;
  const offZ = (size - (maxZ - minZ)) / 2;
  const fit = (x: number, z: number) => [(x - minX + offX) / size, (z - minZ + offZ) / size];

  const outline: number[] = [];
  for (let i = 0; i < count; i += every) outline.push(...fit(xz[i * 2]!, xz[i * 2 + 1]!));
  const markers: number[] = [];
  const pose = { x: 0, z: 0, heading: 0 };
  for (let i = 0; i < laps; i++) {
    poseAt(((i + 0.5) / laps) * trackLength, pose);
    markers.push(...fit(pose.x, pose.z));
  }
  return { outline, markers };
}
