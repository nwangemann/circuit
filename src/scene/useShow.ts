import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { clock } from '../state/overture.ts';

/**
 * Calls `apply` every frame while the opening show plays, and once more when it has ended (and
 * once at the start when it never plays), so whatever it lights is left fully lit. `apply`
 * reads `show` from `state/overture.ts`.
 */
export function useShow(apply: () => void): void {
  const settled = useRef(false);
  useFrame(() => {
    if (!clock.playing && settled.current) return;
    apply();
    settled.current = !clock.playing;
  });
}
