import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { clock } from '../state/overture.ts';

/**
 * Calls `apply` every frame while the opening show plays or the scene answers the title card,
 * and once more when that has ended (and once at the start when the show never plays), so
 * whatever it lights is left fully lit. `apply` reads `show` from `state/overture.ts`.
 */
export function useShow(apply: () => void): void {
  const settled = useRef(false);
  useFrame(() => {
    const active = clock.playing || clock.previewing;
    if (!active && settled.current) return;
    apply();
    settled.current = !active;
  });
}
