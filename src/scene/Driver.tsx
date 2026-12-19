import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { Group } from 'three';
import { createPace } from '../core/pace.ts';
import { createCarInput, driveIntent } from '../core/input.ts';
import { cancelLap, stepLap } from '../core/lap.ts';
import { GRID_POSE, routeForBox } from '../core/layout.ts';
import { DRIVE } from '../core/route.ts';
import { poseAt, trackLength } from '../core/track.ts';
import { cardAt, createTour, stepTour, tourInput } from '../core/tour.ts';
import { createSession, resetSession, stepSession, type Session } from '../core/session.ts';
import { createHero, heroOpen, stepHero } from '../core/hero.ts';
import { squashAt } from '../core/jump.ts';
import { heightForRender, placeSim, poseForRender, type Sim } from '../core/sim.ts';
import { DUST, dustSource } from '../core/smoke.ts';
import { boostLevel, createContact, type CarInput } from '../core/car.ts';
import { PALETTE } from '../core/palette.ts';
import { createStick, type Stick } from '../core/steering.ts';
import { carPose, type CarPose } from '../state/carPose.ts';
import { setFocus } from '../state/focus.ts';
import { setResetHandler } from '../state/commands.ts';
import { setTimeScale, setTour, setTourHandler, tourState } from '../state/tour.ts';
import { KNOWN, LAP_ORDER, entryFor } from '../state/known.ts';
import { lap } from '../state/lap.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { markMoved } from '../state/moved.ts';
import { OTHERS_COUNT, otherBodies } from '../state/otherCars.ts';
import { currentRoute, go } from '../state/route.ts';
import { currentZone, setZone } from '../state/zone.ts';
import { Car } from './Car.tsx';
import { BonkStars } from './BonkStars.tsx';
import { ContactSmoke } from './ContactSmoke.tsx';
import { useKeyboardInput } from './useKeyboardInput.ts';

/** Runs before the chase camera, which reads the pose this writes. */
export const DRIVER_PRIORITY = -2;

/** Clears the input, for a car held in place. */
function noInput(input: CarInput): void {
  input.throttle = 0;
  input.steer = 0;
}

const tourPose = { x: 0, z: 0, heading: 0 };

const NO_STICK: Stick = createStick();

/** The most time the simulation takes from one frame (`core/sim.ts`: twelve steps). */
const MAX_FRAME = 0.1;

/** A move the car makes replaces the address instead of adding to history (ADR 4). */
const REPLACE = { replace: true } as const;

/** Writes a sim's car as drawn this frame into `out` (the visitor's `carPose`, or an AI car's). */
// oxlint-disable-next-line react/only-export-components
export function writePose(sim: Sim, throttle: number, out: CarPose): void {
  poseForRender(sim, out);
  out.speed = sim.state.speed;
  out.steer = sim.state.steer;
  out.throttle = throttle;
  const { jump } = sim;
  out.y = heightForRender(sim);
  out.ground = Math.min(jump.ground, out.y);
  out.climb = jump.climb;
  out.squash = squashAt(jump.sinceLanding, jump.impact);
  out.boost = boostLevel(sim.boost);
  out.along = sim.nearest.along / trackLength;
  out.airborne = jump.airborne;
  out.surface = sim.surface;
}

function makeSession(): Session {
  const session = createSession();
  session.sim.others = otherBodies;
  writePose(session.sim, 0, carPose);
  return session;
}

/** The session's context, one object reused every frame. */
function makeContext() {
  return { known: KNOWN, reduced: false };
}

function setReduced(ctx: { reduced: boolean }, reduced: boolean): void {
  ctx.reduced = reduced;
}

/**
 * Runs the car's session (`core/session.ts`). Each frame it reads the keys (or the touch stick),
 * steps the session for the current route, writes `carPose` and the armed zone, places the car's
 * model (`Car`) at the pose, and forwards the session's events to the route: standing still in a
 * place's area opens it, and holding the throttle on a visit returns to driving. Its contacts feed the
 * smoke (`ContactSmoke`), and its touches of the AI cars the stars (`BonkStars`). The car starts in the garage, and `R` puts it back there while driving.
 */
export function Driver({ stick = NO_STICK }: { stick?: Stick }) {
  const keys = useKeyboardInput();
  const session = useMemo(() => makeSession(), []);
  const input = useMemo(() => createCarInput(), []);
  const ctx = useMemo(() => makeContext(), []);
  const car = useRef<Group>(null);
  // Where this frame's dust starts: a record in the shape the smoke takes a contact in.
  const dust = useMemo(() => createContact(), []);
  const tourRef = useRef(createTour());
  const heroRef = useRef(createHero());
  // `?tour=<0 to 1>` holds the car at that share of the lap, for shots.
  const held = useRef(-1);

  useEffect(() => {
    const tour = tourRef.current;
    const endTour = () => {
      if (!tour.on) return;
      tour.on = false;
      held.current = -1;
      setTour({ on: false, card: -1 });
    };
    const startTour = () => {
      tour.on = true;
      tour.travelled = 0;
      tour.pace = createPace();
      tour.startAlong = carPose.along;
      tour.lastAlong = carPose.along;
      setTour({ on: true, card: -1 });
    };
    setTourHandler(() => {
      if (tour.on) return endTour();
      if (prefersReducedMotion()) return;
      go(DRIVE, REPLACE);
      resetSession(session);
      placeSim(session.sim, GRID_POSE);
      cancelLap(lap);
      writePose(session.sim, 0, carPose);
      startTour();
    });
    const shot = Number(new URLSearchParams(location.search).get('tour'));
    if (new URLSearchParams(location.search).has('tour') && shot >= 0 && shot <= 1) {
      go(DRIVE, REPLACE);
      held.current = shot;
      startTour();
    }
    return () => {
      setTourHandler(null);
      endTour();
    };
  }, [session]);

  useEffect(() => {
    // `R` (through the keymap, on the Drive route only) puts the car back in the garage.
    setResetHandler(() => {
      if (currentRoute().space !== 'drive') return;
      resetSession(session);
      cancelLap(lap);
      writePose(session.sim, 0, carPose);
    });
    return () => setResetHandler(null);
  }, [session]);

  useFrame((_, dt) => {
    const tour = tourRef.current;
    driveIntent(keys, stick, input);
    // The first throttle, brake or steering input, or the first visit to a place, ends the first
    // view and shrinks the title block; notifies once, then returns at once.
    const route = currentRoute();
    // The guided lap: the visitor's first input takes the wheel back (the car keeps its speed);
    // leaving Drive ends it. Held for a shot, it takes no input at all.
    if (tour.on) {
      if (held.current >= 0) {
        noInput(input);
      } else if (route.space !== 'drive' || prefersReducedMotion()) {
        tour.on = false;
        setTour({ on: false, card: -1 });
      } else if (input.throttle !== 0 || input.steer !== 0) {
        tour.on = false;
        setTour({ on: false, card: -1 });
      } else {
        tourInput(tour, session.sim.state, Math.min(dt, MAX_FRAME), input);
      }
    }
    if (tour.on && held.current >= 0) {
      poseAt(held.current * trackLength, tourPose);
      placeSim(session.sim, tourPose);
    }
    if (input.throttle !== 0 || input.steer !== 0 || route.space !== 'drive') markMoved();
    setReduced(ctx, prefersReducedMotion());
    // The first jump of a visit runs in slow motion, the lap clock with it. Never in a guided
    // lap, off Drive, or under reduced motion (the ramp is flat paint then).
    const hero = heroRef.current;
    let scaled = dt;
    if (route.space === 'drive' && !tour.on && !ctx.reduced) {
      scaled = dt * stepHero(hero, session.sim.jump.airborne, Math.min(dt, MAX_FRAME));
    } else {
      hero.t = -1;
      hero.after = -1;
    }
    setTimeScale(dt > 0 ? scaled / dt : 1);
    const heroNow = heroOpen(hero);
    if (heroNow !== tourState().hero) {
      const ramp = session.sim.ramp;
      setTour({ hero: heroNow, heroAt: ramp ? ramp.lip / ramp.lapLength : 0 });
    }
    const event = stepSession(session, route, input, scaled, ctx);
    writePose(session.sim, input.throttle, carPose);
    // The lap timer runs on the simulation's time while driving; a visit ends the lap in hand.
    if (tour.on) {
      // A guided lap is never timed: it counts for no lap time and does not wake the works.
      if (lap.running) cancelLap(lap);
      if (held.current < 0 && stepTour(tour, carPose.along)) {
        tour.on = false;
        setTour({ on: false, card: -1 });
      } else {
        setTour({ card: cardAt(carPose.along, LAP_ORDER.length) });
      }
    } else if (route.space === 'drive') {
      const { nearest, state } = session.sim;
      stepLap(lap, nearest.along, nearest.distance, state.speed, Math.min(scaled, MAX_FRAME));
    } else if (lap.running) cancelLap(lap);
    if (session.zone !== currentZone()) {
      const opens = routeForBox(session.zone, KNOWN);
      setZone(session.zone, opens && entryFor(opens));
    }
    // In the paddock the project whose slice the car is in is in focus (the session keeps the
    // slice, so the focused project is the one stopping opens); a bay with no project focuses
    // nothing. On a visit the panel has the place.
    const slice = route.space === 'drive' ? session.sector : -1;
    setFocus(KNOWN.projects[slice] ? slice : -1);
    // Dust from the rear wheels while driving on grass.
    dustSource(dust, carPose, route.space === 'drive' && session.sim.surface === 'grass');
    car.current?.position.set(carPose.x, 0, carPose.z);
    car.current?.rotation.set(0, carPose.heading, 0);
    // Both stores notify React outside its render; neither is React state set from the frame.
    // Stopping in the garage opens Career where Career opens: at the current role.
    if (event.kind === 'open' && event.route) go(entryFor(event.route), REPLACE);
    else if (event.kind === 'leave') go(DRIVE, REPLACE);
  }, DRIVER_PRIORITY);

  return (
    <>
      <group ref={car}>
        <Car />
      </group>
      <ContactSmoke contact={session.sim.contact} />
      <ContactSmoke contact={dust} params={DUST} colour={PALETTE.dust} />
      {OTHERS_COUNT > 0 && <BonkStars sim={session.sim} />}
    </>
  );
}
