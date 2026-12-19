import { towerYears } from '../core/layout.ts';
import { WORK_ALONG, pulseAt, roleLevel, workLevel, yearRoles } from '../core/works.ts';
import { LAP_ORDER, stopIndex } from './known.ts';
import { lap } from './lap.ts';
import { prefersReducedMotion } from './motion.ts';
import { currentRoute } from './route.ts';

/**
 * How lit each work is this frame (`core/works.ts`), as a share of its own colour: the level the
 * visit has earned plus the pulse after a lap. One plain mutable object, as `show` is, written
 * by `stepWorks` and read by the works' components in their frame code. Nothing is stored
 * between visits: a reload starts again at the base level.
 */
export const works = {
  gate: 0,
  tunnel: 0,
  monogram: 0,
  field: 0,
  fins: 0,
  /** The career tower's slabs, one a year from the bottom (`towerYears`). */
  slabs: new Float32Array(towerYears().length),
};

/** Each slab's roles, as indices into `LAP_ORDER`: the roles whose dates take in its year. */
const SLAB_ROLES = yearRoles(towerYears(), LAP_ORDER, String(new Date().getFullYear()));

const opened = Array.from({ length: LAP_ORDER.length }, () => false);
let openedCount = 0;
let lapsSeen = -1;
/** The clock time the last lap was completed at. */
let pulseFrom = -Infinity;
let stamp = Number.NaN;

/** True once a lap is done and every role is opened: the visit has earned first light. */
export function fullyAwake(): boolean {
  return lap.laps >= 1 && openedCount >= LAP_ORDER.length;
}

/**
 * Brings `works` up to date for the frame at clock time `time` (seconds). Safe to call from
 * every component each frame: it works once per time stamp.
 */
export function stepWorks(time: number): void {
  if (time === stamp) return;
  stamp = time;
  const route = currentRoute();
  const role = route.space === 'career' ? stopIndex(route.stop) : -1;
  if (role >= 0 && !opened[role]) {
    opened[role] = true;
    openedCount += 1;
  }
  if (lapsSeen < 0) lapsSeen = lap.laps;
  if (lap.laps > lapsSeen) pulseFrom = time;
  lapsSeen = lap.laps;

  const reduced = prefersReducedMotion();
  const since = time - pulseFrom;
  const base = workLevel(lap.laps, openedCount);
  const at = (along: number) => base + pulseAt(since, along, reduced);
  works.gate = at(WORK_ALONG.gate);
  works.tunnel = at(WORK_ALONG.tunnel);
  works.monogram = at(WORK_ALONG.monogram);
  works.field = at(WORK_ALONG.field);
  works.fins = at(WORK_ALONG.fins);
  for (let i = 0; i < works.slabs.length; i++) {
    const lit = SLAB_ROLES[i]!.some((r) => opened[r]);
    works.slabs[i] = roleLevel(lit, base) + pulseAt(since, WORK_ALONG.tower, reduced);
  }
}
