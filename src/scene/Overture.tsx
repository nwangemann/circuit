import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { landingStation } from '../core/layout.ts';
import { OVERTURE, overtureAt } from '../core/overture.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { clock, show } from '../state/overture.ts';
import { currentRoute } from '../state/route.ts';

/** Before the `Driver` (−2) and the camera (−1), which read what this writes. */
const SHOW_PRIORITY = -3;

/** A frame longer than this (a stall while the scene compiles) moves the show on by only this. */
const LONGEST_STEP = 1 / 20;

/** `?show=<seconds>` holds the show at that moment, to look at it (only on the landing). */
const HELD_AT = (() => {
  const v = new URLSearchParams(window.location.search).get('show');
  return v !== null && Number.isFinite(Number(v)) ? Number(v) : null;
})();

function skip() {
  clock.time = OVERTURE.duration;
}

/**
 * Runs the opening show (`core/overture.ts`): once, when the page opens on the landing. Each
 * frame it moves the show's clock on and writes the show's values to `state/overture.ts`, where
 * the lights and the camera read them. Any key, press, touch or scroll skips to the end; with
 * reduced motion, or when the page opens anywhere else, the show starts at its end. Renders
 * nothing.
 */
export function Overture() {
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => Math.max(s.size.height, 1));
  const rest = useMemo(() => landingStation({ aspect: width / height }), [width, height]);

  useEffect(() => {
    const plays = currentRoute().space === 'landing' && !prefersReducedMotion();
    clock.time = plays ? (HELD_AT ?? 0) : OVERTURE.duration;
    clock.playing = plays;
    if (!plays || HELD_AT !== null) return;
    const events = ['keydown', 'pointerdown', 'wheel', 'touchstart'] as const;
    for (const e of events) window.addEventListener(e, skip, { passive: true });
    return () => {
      for (const e of events) window.removeEventListener(e, skip);
    };
  }, []);

  useFrame((_, dt) => {
    if (clock.playing) {
      // Leaving the landing by a link ends the show too.
      if (currentRoute().space !== 'landing') skip();
      else if (HELD_AT === null) clock.time += Math.min(dt, LONGEST_STEP);
    }
    if (clock.playing || !show.done) overtureAt(clock.time, rest, show);
    clock.playing = clock.playing && (!show.done || HELD_AT !== null);
  }, SHOW_PRIORITY);
  return null;
}
