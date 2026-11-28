import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { Mesh } from 'three';
import { GRID_POSE, WORLD, surfaceAt } from '../core/layout.ts';
import { createCarInput, driveIntent } from '../core/input.ts';
import { PALETTE } from '../core/palette.ts';
import { advance, createSim, placeSim, poseForRender, type Sim } from '../core/sim.ts';
import { createStick, type Stick } from '../core/steering.ts';
import { carPose } from '../state/carPose.ts';
import { isTextEntry, useKeyboardInput } from './useKeyboardInput.ts';

/** The car for now: a box the car's size. */
const BOX = { width: 1.9, height: 0.8, length: 3.6 } as const;

/** Runs before the chase camera, which reads the pose this writes. */
export const DRIVER_PRIORITY = -2;

const NO_STICK: Stick = createStick();

function writePose(sim: Sim, throttle: number): void {
  poseForRender(sim, carPose);
  carPose.speed = sim.state.speed;
  carPose.steer = sim.state.steer;
  carPose.throttle = throttle;
}

function makeSim(): Sim {
  const sim = createSim(WORLD, surfaceAt, GRID_POSE);
  writePose(sim, 0);
  return sim;
}

/**
 * Owns the car's simulation. Each frame it reads the keys (or the touch stick), advances the
 * fixed-step simulation, writes `carPose`, and moves the car's box. `R` puts the car back on the
 * grid.
 */
export function Driver({ stick = NO_STICK }: { stick?: Stick }) {
  const keys = useKeyboardInput();
  const sim = useMemo(() => makeSim(), []);
  const input = useMemo(() => createCarInput(), []);
  const box = useRef<Mesh>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyR' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTextEntry(e.target)) return;
      placeSim(sim, GRID_POSE);
      writePose(sim, 0);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sim]);

  useFrame((_, dt) => {
    driveIntent(keys, stick, input);
    advance(sim, input, dt);
    writePose(sim, input.throttle);
    const mesh = box.current;
    if (!mesh) return;
    mesh.position.set(carPose.x, BOX.height / 2, carPose.z);
    mesh.rotation.set(0, carPose.heading, 0);
  }, DRIVER_PRIORITY);

  return (
    <mesh ref={box}>
      <boxGeometry args={[BOX.width, BOX.height, BOX.length]} />
      <meshLambertMaterial color={PALETTE.livery} flatShading />
    </mesh>
  );
}
