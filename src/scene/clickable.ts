import type { ThreeEvent } from '@react-three/fiber';
import type { Route } from '../core/route.ts';
import { go } from '../state/route.ts';

/** A press that moves further than this, in pixels, is a drag, not a click. */
const CLICK_SLOP_PX = 6;

const onPointerOver = (e: ThreeEvent<PointerEvent>) => {
  e.stopPropagation();
  document.body.style.cursor = 'pointer';
};
const onPointerOut = () => {
  document.body.style.cursor = '';
};

/**
 * The props that make an object in the scene open a place: a click goes to `to`, and the
 * pointer shows a hand over it. Spread them on a mesh or a group. With no `to` the object
 * does nothing.
 */
export function opens(to: Route | undefined) {
  if (!to) return {};
  return {
    onClick: (e: ThreeEvent<MouseEvent>) => {
      // Only the nearest object under the pointer answers.
      e.stopPropagation();
      // React Three Fiber still sends a click after a drag; `delta` is how far it moved.
      if (e.delta > CLICK_SLOP_PX) return;
      go(to);
    },
    onPointerOver,
    onPointerOut,
  };
}

/**
 * The same for an instanced mesh whose instances open different places: `routes[i]` is where
 * instance `i` goes, and an instance with no route does nothing.
 */
export function opensEach(routes: readonly (Route | undefined)[]) {
  return {
    onClick: (e: ThreeEvent<MouseEvent>) => {
      const to = e.instanceId === undefined ? undefined : routes[e.instanceId];
      if (!to) return;
      e.stopPropagation();
      if (e.delta > CLICK_SLOP_PX) return;
      go(to);
    },
    onPointerMove: (e: ThreeEvent<PointerEvent>) => {
      const to = e.instanceId === undefined ? undefined : routes[e.instanceId];
      if (to) e.stopPropagation();
      document.body.style.cursor = to ? 'pointer' : '';
    },
    onPointerOut,
  };
}
