import { MARK_ALONG, WORK_ALONG, pulseAt, roleLevel, workLevel } from '../core/works.ts';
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
  /** The career tower's slabs and the year marks, one per role in lap order. */
  slabs: new Float32Array(LAP_ORDER.length),
  marks: new Float32Array(LAP_ORDER.length),
};

const opened = Array.from({ length: LAP_ORDER.length }, () => false);
let openedCount = 0;
let lapsSeen = -1;
/** The clock time the last lap was completed at. */
let pulseFrom = -Infinity;
let stamp = Number.NaN;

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
  for (let i = 0; i < works.marks.length; i++) {
    works.marks[i] = roleLevel(opened[i]!, base) + pulseAt(since, MARK_ALONG[i] ?? 0, reduced);
    works.slabs[i] = roleLevel(opened[i]!, base) + pulseAt(since, WORK_ALONG.tower, reduced);
  }
}
