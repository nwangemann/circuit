import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useSyncExternalStore } from 'react';
import { CAR } from '../core/car.ts';
import { createDirector, stepDirector } from '../core/director.ts';
import { NO_INSET, dockInset, panelInset, stationFor } from '../core/layout.ts';
import { carPose } from '../state/carPose.ts';
import { projectIndex } from '../state/known.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { hasMoved, subscribeMoved } from '../state/moved.ts';
import { currentRoute, subscribeRoute } from '../state/route.ts';

/** Runs after the `Driver`, which writes the pose this reads, and before the frame is drawn. */
const CAMERA_PRIORITY = -1;

/**
 * The one camera (`core/director.ts`). While driving it is the chase camera, kept indoors while
 * the car is in the garage. At a place it rests at the route's station, and until the visitor
 * first drives it rests at the first view of the garage; between station and chase it swings
 * round the car. The station is worked out when the route, the window's shape or the first
 * input changes it, never per frame, because the director starts a new move when the station
 * object changes. Nothing else moves the camera. Renders nothing.
 */
export function CameraDirector() {
  const route = useSyncExternalStore(subscribeRoute, currentRoute);
  const moved = useSyncExternalStore(subscribeMoved, hasMoved);
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => Math.max(s.size.height, 1));
  const station = useMemo(() => {
    const home = route.space === 'home';
    // Driving: no station. Home before the first input is the first view.
    if (home && moved) return null;
    return stationFor(route, {
      aspect: width / height,
      projectIndex: route.space === 'projects' ? projectIndex(route.project) : -1,
      inset: home ? NO_INSET : panelInset(width, height),
      dock: dockInset(height),
    });
  }, [route, moved, width, height]);
  const director = useMemo(() => createDirector(), []);

  useFrame(({ camera, size }, dt) => {
    const aspect = size.width / Math.max(size.height, 1);
    stepDirector(director, carPose, station, aspect, dt, prefersReducedMotion(), CAR.maxSpeed);
    const { position, target } = director;
    camera.position.set(position[0], position[1], position[2]);
    camera.lookAt(target[0], target[1], target[2]);
  }, CAMERA_PRIORITY);
  return null;
}
