import type { Vec3 } from './layout.ts';

/** Where a world point lands in a camera's view. */
export interface Projected {
  /** −1 at the left edge of the view to 1 at the right. */
  x: number;
  /** −1 at the bottom edge to 1 at the top. */
  y: number;
  /** Whether the point is in front of the camera. */
  ahead: boolean;
}

/**
 * Projects a world point for a camera at `position` looking at `target`, up +Y, with a vertical
 * field of view of `fovDeg` and the window's `aspect` (width ÷ height). The tests use it to
 * check what a camera station or the chase camera has in view.
 */
export function projectPoint(
  position: Vec3,
  target: Vec3,
  fovDeg: number,
  aspect: number,
  point: Vec3,
): Projected {
  let fx = target[0] - position[0];
  let fy = target[1] - position[1];
  let fz = target[2] - position[2];
  const fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl;
  fy /= fl;
  fz /= fl;
  // right = forward × up
  let rx = -fz;
  let rz = fx;
  const rl = Math.hypot(rx, rz) || 1;
  rx /= rl;
  rz /= rl;
  // up = right × forward
  const ux = -rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy;
  const dx = point[0] - position[0];
  const dy = point[1] - position[1];
  const dz = point[2] - position[2];
  const depth = dx * fx + dy * fy + dz * fz;
  const t = Math.tan((fovDeg * Math.PI) / 360);
  return {
    x: (dx * rx + dz * rz) / (depth * t * aspect),
    y: (dx * ux + dy * uy + dz * uz) / (depth * t),
    ahead: depth > 0,
  };
}
