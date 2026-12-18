import { useFrame } from '@react-three/fiber';

/** After the camera director (−1), before the frame is drawn. */
const HOLD_PRIORITY = -0.5;

const HELD_CAMERA = (() => {
  const v = new URLSearchParams(window.location.search).get('cam')?.split(',').map(Number);
  return v?.length === 6 && v.every(Number.isFinite) ? v : null;
})();

/**
 * For judging a frame the site's own camera never takes: `?look&cam=x,y,z,tx,ty,tz` holds the
 * camera there, after the director has placed it, on every tier. Renders nothing.
 */
export function CameraHold() {
  useFrame(({ camera }) => {
    if (!HELD_CAMERA) return;
    const [x, y, z, tx, ty, tz] = HELD_CAMERA;
    camera.position.set(x!, y!, z!);
    camera.lookAt(tx!, ty!, tz!);
  }, HOLD_PRIORITY);
  return null;
}
