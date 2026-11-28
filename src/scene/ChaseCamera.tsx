import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import { CAR } from '../core/car.ts';
import { createChase, stepChase } from '../core/chase.ts';
import { carPose } from '../state/carPose.ts';
import { prefersReducedMotion } from '../state/motion.ts';

/** Runs after the `Driver`, which writes the pose this reads, and before the frame is drawn. */
const CAMERA_PRIORITY = -1;

/**
 * The chase camera: behind and above the car, following its heading a little lazily
 * (`core/chase.ts`). Moves the default camera; renders nothing.
 */
export function ChaseCamera() {
  const chase = useMemo(() => createChase(), []);
  useFrame(({ camera, size }, dt) => {
    stepChase(chase, carPose, size.width / size.height, dt, prefersReducedMotion(), CAR.maxSpeed);
    camera.position.set(chase.x, chase.y, chase.z);
    camera.lookAt(chase.targetX, chase.targetY, chase.targetZ);
  }, CAMERA_PRIORITY);
  return null;
}
