import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { Group } from 'three';
import { START_POSE, WORLD, surfaceAt } from '../core/layout.ts';
import { createCarInput, driveIntent } from '../core/input.ts';
import { advance, createSim, placeSim, poseForRender, type Sim } from '../core/sim.ts';
import { createStick, type Stick } from '../core/steering.ts';
import { carPose } from '../state/carPose.ts';
import { markMoved } from '../state/moved.ts';
import { Car } from './Car.tsx';
import { ContactSmoke } from './ContactSmoke.tsx';
import { isTextEntry, useKeyboardInput } from './useKeyboardInput.ts';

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
  const sim = createSim(WORLD, surfaceAt, START_POSE);
  writePose(sim, 0);
  return sim;
}

/**
 * Owns the car's simulation. Each frame it reads the keys (or the touch stick), advances the
 * fixed-step simulation, writes `carPose`, and places the car's model (`Car`) at the pose. Its
 * contacts feed the smoke (`ContactSmoke`). The car starts in the garage, and `R` puts it back
 * there.
 */
export function Driver({ stick = NO_STICK }: { stick?: Stick }) {
  const keys = useKeyboardInput();
  const sim = useMemo(() => makeSim(), []);
  const input = useMemo(() => createCarInput(), []);
  const car = useRef<Group>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyR' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTextEntry(e.target)) return;
      placeSim(sim, START_POSE);
      writePose(sim, 0);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sim]);

  useFrame((_, dt) => {
    driveIntent(keys, stick, input);
    // The first throttle or brake shrinks the title block; notifies once, then returns at once.
    if (input.throttle !== 0) markMoved();
    advance(sim, input, dt);
    writePose(sim, input.throttle);
    car.current?.position.set(carPose.x, 0, carPose.z);
    car.current?.rotation.set(0, carPose.heading, 0);
  }, DRIVER_PRIORITY);

  return (
    <>
      <group ref={car}>
        <Car />
      </group>
      <ContactSmoke contact={sim.contact} />
    </>
  );
}
