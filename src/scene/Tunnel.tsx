import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { BoxGeometry, Color, type InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { TUNNEL, tunnelFrames } from '../core/layout.ts';
import { TUNNEL_LIGHT, tunnelGlow } from '../core/look.ts';
import { PALETTE } from '../core/palette.ts';
import { nearestOnTrack, trackLength, type TrackNearest } from '../core/track.ts';
import { carPose } from '../state/carPose.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { show } from '../state/overture.ts';
import { stepWorks, works } from '../state/works.ts';

const UNIT = new BoxGeometry(1, 1, 1);
const UP = new Vector3(0, 1, 0);
const tint = new Color();
const near: TrackNearest = { index: 0, distance: 0, along: 0 };
/** The masts' mean level the colours were last written at, so the show's end is written once. */
let lastMasts = -1;
/** The same for how awake the work is (`state/works.ts`). */
let lastAwake = -1;

/** The frames' instance colours: three instances (two legs and a lintel) for each frame. */
function glowFrames(
  mesh: InstancedMesh | null,
  glow: Float32Array,
  alongs: readonly number[],
  dt: number,
): void {
  if (!mesh) return;
  const reduced = prefersReducedMotion();
  nearestOnTrack(carPose.x, carPose.z, near);
  // In the opening show the frames come up with the masts, as the lights do.
  let masts = 0;
  for (const mast of show.masts) masts += mast / show.masts.length;
  let changed = false;
  for (let i = 0; i < alongs.length; i++) {
    let gap = near.along - alongs[i]!;
    // The lap's seam: nothing of the tunnel is near it, but the car may be.
    if (gap > trackLength / 2) gap -= trackLength;
    else if (gap < -trackLength / 2) gap += trackLength;
    const level = reduced ? TUNNEL_LIGHT.still : tunnelGlow(glow[i]!, gap, dt);
    const shown = level * masts * works.tunnel;
    if (level === glow[i] && masts === lastMasts && works.tunnel === lastAwake) continue;
    glow[i] = level;
    tint.setScalar(shown);
    for (let k = 0; k < 3; k++) mesh.setColorAt(i * 3 + k, tint);
    changed = true;
  }
  lastMasts = masts;
  lastAwake = works.tunnel;
  if (changed && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

/**
 * The tunnel (docs/world.md, "Around the lap"): square lit frames one behind another over the
 * top straight, from `tunnelFrames` in `core/layout.ts`. Each idles dim and flares as the car
 * passes under it, then falls back (`tunnelGlow`); not under reduced motion, where all hold one
 * level. One instanced mesh of 78 boxes, so one draw call. Not solid.
 */
export function Tunnel() {
  const mesh = useRef<InstancedMesh>(null);
  const frames = useMemo(() => tunnelFrames(), []);
  const alongs = useMemo(() => frames.map((f) => f.along), [frames]);
  const glow = useMemo(() => new Float32Array(frames.length).fill(TUNNEL_LIGHT.idle), [frames]);

  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const matrix = new Matrix4();
    const turn = new Quaternion();
    const at = new Vector3();
    const size = new Vector3();
    const start = new Color().setScalar(TUNNEL_LIGHT.idle);
    frames.forEach((f, i) => {
      // Square to the road: the frame's face looks along the heading, so its width runs across it.
      turn.setFromAxisAngle(UP, f.heading);
      const put = (k: number, across: number, y: number, w: number, h: number) => {
        // The car's right at heading h is (−cos h, sin h).
        at.set(f.x - Math.cos(f.heading) * across, y, f.z + Math.sin(f.heading) * across);
        m.setMatrixAt(i * 3 + k, matrix.compose(at, turn, size.set(w, h, TUNNEL.bar)));
        m.setColorAt(i * 3 + k, start);
      };
      // Legs stand from the ground; the lintel spans their outer faces.
      put(0, -f.half, TUNNEL.height / 2, TUNNEL.bar, TUNNEL.height + TUNNEL.bar);
      put(1, f.half, TUNNEL.height / 2, TUNNEL.bar, TUNNEL.height + TUNNEL.bar);
      put(2, 0, TUNNEL.height + TUNNEL.bar / 2, 2 * f.half + TUNNEL.bar, TUNNEL.bar);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [frames]);

  useFrame(({ clock }, delta) => {
    stepWorks(clock.elapsedTime);
    glowFrames(mesh.current, glow, alongs, delta);
  });

  return (
    <instancedMesh ref={mesh} args={[UNIT, undefined, frames.length * 3]} frustumCulled={false}>
      <meshBasicMaterial color={PALETTE.signCool} />
    </instancedMesh>
  );
}
