import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { landingStation } from '../core/layout.ts';
import { OVERTURE, overtureAt, previewAt, stepPreviewStrength } from '../core/overture.ts';
import { LANDING, SPACES, type Space } from '../core/route.ts';
import { setReplayHandler } from '../state/commands.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { answer, clock, show, startReplay } from '../state/overture.ts';
import { currentPreview, setPreview } from '../state/preview.ts';
import { currentRoute, go } from '../state/route.ts';
import { drawnAt } from '../state/visibility.ts';
import { Fireworks } from './Fireworks.tsx';
import { Swarm } from './Swarm.tsx';

/** Before the `Driver` (−2) and the camera (−1), which read what this writes. */
const SHOW_PRIORITY = -3;

/** A frame longer than this (a stall while the scene compiles) moves the show on by only this. */
const LONGEST_STEP = 1 / 20;

/**
 * How long the show waits at its start after the scene's first frames, in milliseconds: the
 * resume fades out (0.4 s) and then the scene fades in (0.4 s, `index.css`), so the show begins
 * as the scene is fully there.
 */
const HAND_OVER_MS = 800;

/** Whether the page is still handing over from the resume to the scene. */
function handingOver(): boolean {
  const drawn = drawnAt();
  return drawn === null || performance.now() - drawn < HAND_OVER_MS;
}

/** `?show=<seconds>` holds the show at that moment, to look at it (only on the landing). */
const HELD_AT = (() => {
  const v = new URLSearchParams(window.location.search).get('show');
  return v !== null && Number.isFinite(Number(v)) ? Number(v) : null;
})();

/** `?preview=<space>` points at a destination from the start, to look at the scene's answer. */
const HELD_PREVIEW = (() => {
  const v = new URLSearchParams(window.location.search).get('preview');
  return SPACES.find((s) => s === v) ?? null;
})();

/** Whether the page was last told the show is playing (`data-show-playing` on the root). */
let shown = false;

/** Skipping goes to the very end: the volley's tail too, so no spark is left. */
function skip() {
  clock.time = OVERTURE.volley.to;
}

/** The dock's Showcase button: back to the landing, where the car waits on the grid, and the show from its start. */
function replay() {
  if (prefersReducedMotion()) return;
  go(LANDING);
  startReplay();
}

/**
 * Runs the opening show (`core/overture.ts`): once, when the page opens on the landing, and again
 * from the start whenever the dock's Showcase button asks (`state/commands.ts`). Each
 * frame it moves the show's clock on and writes the show's values to `state/overture.ts`, where
 * the lights and the camera read them. It waits at its start until the scene has faded in over
 * the resume. Any key, press, touch or scroll skips to the end; with
 * reduced motion, or when the page opens anywhere else, the show starts at its end. Once it is
 * over, the destination pointed at on the title card lights its place (`previewAt`). Renders
 * the show's swarm (`Swarm.tsx`) while the show plays and its volley (`Fireworks.tsx`) until the
 * last spark has faded, a little after the show proper: the clock runs on to `OVERTURE.volley.to`
 * while the card already takes input. Nothing is rendered once they have ended, or at all when
 * the show never plays: the meshes and their geometry go with them.
 */
export function Overture() {
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => Math.max(s.size.height, 1));
  const rest = useMemo(() => landingStation({ aspect: width / height }), [width, height]);
  // Whether the swarm is mounted: only for a show that plays, and only until it ends.
  const [swarming, setSwarming] = useState(
    () => currentRoute().space === 'landing' && !prefersReducedMotion(),
  );
  const swarmed = useRef(swarming);
  // Whether the volley is mounted: until its last spark has faded, a little after the show.
  const [sparking, setSparking] = useState(swarming);
  const sparked = useRef(sparking);

  useEffect(() => {
    const plays = currentRoute().space === 'landing' && !prefersReducedMotion();
    clock.time = plays ? (HELD_AT ?? 0) : OVERTURE.volley.to;
    clock.playing = plays;
    if (HELD_PREVIEW) setPreview(HELD_PREVIEW);
    if (HELD_AT !== null) return;
    // Listening from the start, so a replay can be skipped too; with no show playing, skipping
    // changes nothing. The press that asks for a replay is skipped before the replay starts.
    const events = ['keydown', 'pointerdown', 'wheel', 'touchstart'] as const;
    for (const e of events) window.addEventListener(e, skip, { passive: true });
    setReplayHandler(prefersReducedMotion() ? null : replay);
    return () => {
      for (const e of events) window.removeEventListener(e, skip);
      setReplayHandler(null);
    };
  }, []);

  useFrame((_, dt) => {
    // A replay asked for: the show from its start, with its swarm and volley.
    if (clock.pending) {
      clock.pending = false;
      clock.time = 0;
      clock.playing = true;
      swarmed.current = true;
      sparked.current = true;
      setSwarming(true);
      setSparking(true);
    }
    // After the show proper the clock runs on while sparks are still falling.
    const tailing = sparked.current && !clock.playing;
    if (clock.playing || tailing) {
      // Leaving the landing by a link ends the show too.
      if (currentRoute().space !== 'landing') skip();
      // Held at its start while the page hands over from the resume to the scene.
      else if (HELD_AT === null && !(clock.time === 0 && handingOver())) {
        clock.time += Math.min(dt, LONGEST_STEP);
      }
    }
    if (clock.playing || tailing || !show.done) overtureAt(clock.time, rest, show);
    clock.playing = clock.playing && (!show.done || HELD_AT !== null);
    if (swarmed.current && !clock.playing) {
      swarmed.current = false;
      setSwarming(false);
    }
    if (sparked.current && !clock.playing && clock.time >= OVERTURE.volley.to) {
      sparked.current = false;
      setSparking(false);
    }
    // The page hides the corner's buttons, except the plain resume, while the show plays.
    if (shown !== clock.playing) {
      shown = clock.playing;
      document.documentElement.toggleAttribute('data-show-playing', shown);
    }
    if (!clock.playing) answerPreview(dt);
  }, SHOW_PRIORITY);
  return (
    <>
      {swarming && <Swarm />}
      {sparking && <Fireworks />}
    </>
  );
}

/**
 * After the show: brings the answer to the destination pointed at up, keeps it running while it
 * is pointed at, and lets it go when nothing is. A different destination starts its own answer
 * once the last one has faded.
 */
function answerPreview(dt: number): void {
  const pointed: Space | null = currentRoute().space === 'landing' ? currentPreview() : null;
  if (answer.strength === 0 && pointed !== answer.space) {
    answer.space = pointed;
    answer.time = 0;
  }
  const on = pointed !== null && pointed === answer.space;
  answer.strength = stepPreviewStrength(answer.strength, on, Math.min(dt, LONGEST_STEP));
  answer.time += Math.min(dt, LONGEST_STEP);
  if (answer.strength > 0 || clock.previewing) {
    previewAt(answer.time, answer.space, answer.strength, prefersReducedMotion(), show);
  }
  clock.previewing = answer.strength > 0;
}
