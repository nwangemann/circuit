import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { PerspectiveCamera } from 'three';
import { CAR } from '../core/car.ts';
import { CHASE, chaseFov } from '../core/chase.ts';
import { createDirector, followPath, startMove, stepDirector } from '../core/director.ts';
import {
  NO_INSET,
  arrivalStation,
  landingCardInset,
  landingLean,
  moveBetween,
  dockInset,
  panelInset,
  stationFor,
  type Station,
  type StationContext,
} from '../core/layout.ts';
import { carPose } from '../state/carPose.ts';
import { lens } from '../state/lens.ts';
import {
  IDLE,
  SHOTS,
  idleShot,
  kindFor,
  rampCamera,
  shotAt,
  tourCamera,
} from '../core/tourCams.ts';
import { nearestOther, otherPoses } from '../state/otherCars.ts';
import { projectIndex } from '../state/known.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { hasMoved, subscribeMoved } from '../state/moved.ts';
import { clock, show } from '../state/overture.ts';
import { currentPreview, subscribePreview } from '../state/preview.ts';
import { currentRoute, subscribeRoute } from '../state/route.ts';
import { setTour, tourState } from '../state/tour.ts';

const tourPosition: [number, number, number] = [0, 0, 0];
const tourTarget: [number, number, number] = [0, 0, 0];
const idleCar = { x: 0, z: 0, heading: 0 };

/** Whether the idle view may run at all: not under reduced motion, automation, `?show=`, `?cam=`. */
function idleAllowed(): boolean {
  if (prefersReducedMotion()) return false;
  const q = new URLSearchParams(window.location.search);
  // `?idle` is the flag for shots, so it also runs in an automated browser.
  if (navigator.webdriver && !q.has('idle')) return false;
  return !q.has('show') && !q.has('cam');
}

/** Sets the camera's field of view, through a call so per-frame code mutates no hook value. */
function widen(camera: PerspectiveCamera, fov: number): void {
  camera.fov = fov;
  camera.updateProjectionMatrix();
}

/** Runs after the `Driver`, which writes the pose this reads, and before the frame is drawn. */
const CAMERA_PRIORITY = -1;

/**
 * The one camera (`core/director.ts`). While driving it is the chase camera, kept indoors while
 * the car is in the garage. At a place it rests at the route's station, and until the visitor
 * first drives in Drive it rests at the first view of the garage. When the site opens on Career
 * (the default) or Drive it arrives from high over the apron; between station and chase it swings round the car. The station is worked out when the route, the window's shape or the first
 * input changes it, never per frame, because the director starts a new move when the station
 * object changes. On the landing it rests behind the car on the grid, and while the opening
 * show plays it is on the show's path; a destination pointed at on the title card leans it
 * toward that place. Leaving the landing, and coming back to it, is one timed move
 * (`moveBetween`), not under reduced motion. Nothing else moves the camera. Renders nothing.
 */
export function CameraDirector() {
  const route = useSyncExternalStore(subscribeRoute, currentRoute);
  const moved = useSyncExternalStore(subscribeMoved, hasMoved);
  const preview = useSyncExternalStore(subscribePreview, currentPreview);
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => Math.max(s.size.height, 1));
  const { station, arrival } = useMemo((): { station: Station | null; arrival: Station | null } => {
    // The landing rests behind the car on the grid; the opening show flies the camera there.
    // A destination pointed at on the title card leans the view toward its place.
    if (route.space === 'landing') {
      const card = landingCardInset(width, height);
      return { station: landingLean({ aspect: width / height }, preview, card), arrival: null };
    }
    const drive = route.space === 'drive';
    // Driving: no station. Drive before the first input is the first view of the garage.
    if (drive && moved) return { station: null, arrival: null };
    const ctx: StationContext = {
      aspect: width / height,
      projectIndex: route.space === 'projects' ? projectIndex(route.project) : -1,
      inset: drive ? NO_INSET : panelInset(width, height),
      dock: dockInset(height),
    };
    // In Drive and in Career (the default view) the camera arrives from high over the apron,
    // toward the garage; the director uses this on its first step only. Another place opened
    // from a link starts at its station.
    const arrives = drive || route.space === 'career';
    return { station: stationFor(route, ctx), arrival: arrives ? arrivalStation(ctx) : null };
  }, [route, moved, width, height, preview]);
  const director = useMemo(() => createDirector(), []);
  // Before the first frame draws with the new station: a route that leaves or reaches the
  // landing starts a timed move from where the camera is now.
  const last = useRef(route.space);
  const fov = useRef<number>(CHASE.fovDeg);
  useLayoutEffect(() => {
    const from = last.current;
    last.current = route.space;
    const move = moveBetween(from, route.space);
    if (move && !prefersReducedMotion()) startMove(director, move);
  }, [route, director]);

  // Seconds of the page's clock at the last input, and when the idle view began (−1: not idle).
  const lastInput = useRef(0);
  const idleSince = useRef(-1);
  useEffect(() => {
    lastInput.current = performance.now() / 1000;
    const onInput = () => {
      lastInput.current = performance.now() / 1000;
      if (idleSince.current >= 0) {
        idleSince.current = -1;
        setTour({ idle: false });
      }
    };
    const events = ['keydown', 'pointermove', 'pointerdown', 'wheel'] as const;
    for (const e of events) window.addEventListener(e, onInput, { passive: true });
    return () => {
      for (const e of events) window.removeEventListener(e, onInput);
    };
  }, []);

  useFrame(({ camera, size }, dt) => {
    const aspect = size.width / Math.max(size.height, 1);
    stepDirector(
      director,
      carPose,
      station,
      aspect,
      dt,
      prefersReducedMotion(),
      CAR.maxSpeed,
      arrival,
    );
    if (clock.playing) followPath(director, show.position, show.target);
    // The guided lap: the view cuts to the camera placed for the car's part of the lap.
    // The crane shot counts as a miniature (`lens.force`) while it has the view, and no other time.
    let crane = false;
    if (tourState().on) {
      const index = shotAt(carPose.along);
      const shot = SHOTS[index]!;
      crane = shot.kind === 'crane';
      if (tourState().shot !== index) setTour({ shot: index });
      if (kindFor(shot, aspect) !== 'chase') {
        for (let i = 0; i < 3; i++) {
          tourPosition[i] = director.position[i]!;
          tourTarget[i] = director.target[i]!;
        }
        tourCamera(shot, carPose, aspect, tourPosition, tourTarget);
        followPath(director, tourPosition, tourTarget);
      }
    }
    lens.force = crane;
    // The first jump of a visit: a low camera beside the ramp has the view while the window is open.
    if (tourState().hero) {
      rampCamera(tourState().heroAt, carPose, tourPosition, tourTarget);
      followPath(director, tourPosition, tourTarget);
    }
    // The idle landing: trackside cameras follow the AI cars; the visitor's car stays put.
    const now = performance.now() / 1000;
    if (route.space === 'landing' && !clock.playing && !tourState().on && idleAllowed()) {
      const asked = new URLSearchParams(window.location.search).has('idle');
      if (idleSince.current < 0 && (asked || now - lastInput.current >= IDLE.after)) {
        idleSince.current = now;
        setTour({ idle: true });
      }
      if (idleSince.current >= 0) {
        const shot = idleShot(now - idleSince.current);
        for (let i = 0; i < 3; i++) {
          tourPosition[i] = director.position[i]!;
          tourTarget[i] = director.target[i]!;
        }
        tourCamera(shot, idleCar, aspect, tourPosition, tourTarget);
        const k = nearestOther(tourPosition[0], tourPosition[2]);
        if (k < 0) {
          idleSince.current = -1;
          lastInput.current = now;
          setTour({ idle: false });
        } else {
          const o = otherPoses[k]!;
          idleCar.x = o.x;
          idleCar.z = o.z;
          idleCar.heading = o.heading;
          tourCamera(shot, idleCar, aspect, tourPosition, tourTarget);
          followPath(director, tourPosition, tourTarget);
        }
      }
    } else if (idleSince.current >= 0) {
      idleSince.current = -1;
      setTour({ idle: false });
    }
    const { position, target } = director;
    camera.position.set(position[0], position[1], position[2]);
    camera.lookAt(target[0], target[1], target[2]);
    // A boost widens the view a little; only a visible change costs a new projection.
    const wide = chaseFov(fov.current, carPose.boost, dt, prefersReducedMotion());
    fov.current = wide;
    if ('fov' in camera && Math.abs(camera.fov - wide) > 0.01) widen(camera, wide);
  }, CAMERA_PRIORITY);
  return null;
}
