import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  MeshBasicMaterial,
  type Vector3,
} from 'three';
import { PALETTE } from '../core/palette.ts';
import { TRAIL, createTrail, stepTrail, trailFade, trailLevel, type Trail } from '../core/trail.ts';
import { carPose } from '../state/carPose.ts';
import { prefersReducedMotion } from '../state/motion.ts';

const SIDES = [1, -1] as const;
const N = TRAIL.points;

interface Trails {
  trails: readonly Trail[];
  geometry: BufferGeometry;
  positions: BufferAttribute;
  colours: BufferAttribute;
  material: MeshBasicMaterial;
  base: Color;
  hot: Color;
}

/** Two ribbons in one geometry: two vertices for each point of each trail. */
function createTrails(): Trails {
  const geometry = new BufferGeometry();
  const positions = new BufferAttribute(new Float32Array(SIDES.length * N * 2 * 3), 3);
  const colours = new BufferAttribute(new Float32Array(SIDES.length * N * 2 * 3), 3);
  positions.setUsage(DynamicDrawUsage);
  colours.setUsage(DynamicDrawUsage);
  const index: number[] = [];
  SIDES.forEach((_, s) => {
    for (let i = 0; i < N - 1; i++) {
      const a = (s * N + i) * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', colours);
  geometry.setIndex(index);
  return {
    trails: SIDES.map(() => createTrail()),
    geometry,
    positions,
    colours,
    // Additive, so the lit look leaves its colour alone and it is light, not paint.
    material: new MeshBasicMaterial({
      vertexColors: true,
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      fog: false,
    }),
    base: new Color(PALETTE.liveryAccent),
    hot: new Color(PALETTE.kerbWhite),
  };
}

/**
 * Lays this frame's points and rebuilds the ribbons, each turned to face the camera so it has
 * its width from any side. A point's light is the speed's level times what its age leaves.
 */
function update(t: Trails, camera: Vector3, time: number, still: boolean): void {
  const p = carPose;
  const sin = Math.sin(p.heading);
  const cos = Math.cos(p.heading);
  const level = still ? 0 : trailLevel(p.speed) * TRAIL.peak;
  const half = TRAIL.halfWidth + (TRAIL.boostHalfWidth - TRAIL.halfWidth) * p.boost;
  const r = t.base.r + (t.hot.r - t.base.r) * p.boost * 0.6;
  const g = t.base.g + (t.hot.g - t.base.g) * p.boost * 0.6;
  const b = t.base.b + (t.hot.b - t.base.b) * p.boost * 0.6;
  const pos = t.positions.array as Float32Array;
  const col = t.colours.array as Float32Array;
  SIDES.forEach((side, s) => {
    const trail = t.trails[s]!;
    // The car's left is (cos, −sin) and its forward (sin, cos).
    const ox = side * TRAIL.side;
    stepTrail(
      trail,
      p.x + cos * ox - sin * TRAIL.back,
      p.y + TRAIL.up,
      p.z - sin * ox - cos * TRAIL.back,
      time,
    );
    const { xyz, born, count } = trail;
    for (let i = 0; i < N; i++) {
      const k = Math.min(i, count - 1);
      const before = Math.max(0, k - 1);
      const after = Math.min(count - 1, k + 1);
      const x = xyz[k * 3]!;
      const y = xyz[k * 3 + 1]!;
      const z = xyz[k * 3 + 2]!;
      // Along the trail, and from the point to the camera: the ribbon's width is across both.
      const tx = xyz[before * 3]! - xyz[after * 3]!;
      const ty = xyz[before * 3 + 1]! - xyz[after * 3 + 1]!;
      const tz = xyz[before * 3 + 2]! - xyz[after * 3 + 2]!;
      const cx = camera.x - x;
      const cy = camera.y - y;
      const cz = camera.z - z;
      let wx = ty * cz - tz * cy;
      let wy = tz * cx - tx * cz;
      let wz = tx * cy - ty * cx;
      const fade = i < count ? trailFade(time - born[k]!) : 0;
      const reach =
        (half * (TRAIL.taper + (1 - TRAIL.taper) * fade)) / (Math.hypot(wx, wy, wz) || 1);
      wx *= reach;
      wy *= reach;
      wz *= reach;
      const v = (s * N + i) * 6;
      pos[v] = x + wx;
      pos[v + 1] = y + wy;
      pos[v + 2] = z + wz;
      pos[v + 3] = x - wx;
      pos[v + 4] = y - wy;
      pos[v + 5] = z - wz;
      const light = level * fade;
      col[v] = col[v + 3] = r * light;
      col[v + 1] = col[v + 4] = g * light;
      col[v + 2] = col[v + 5] = b * light;
    }
  });
  t.positions.needsUpdate = true;
  t.colours.needsUpdate = true;
}

/**
 * The light trails behind the visitor's car: a ribbon from each lit edge of the rear wing, as
 * long as the car is fast and gone in under half a second, wider and paler on a boost. One draw
 * call; the lit look's bloom and the wet road's mirror do the rest. Dark under reduced motion.
 */
export function CarTrails() {
  const t = useMemo(() => createTrails(), []);
  useEffect(
    () => () => {
      t.geometry.dispose();
      t.material.dispose();
    },
    [t],
  );
  // After the chase camera has moved (−1), before the mirror (0.5) and the picture (1).
  useFrame(({ camera, clock }) => {
    update(t, camera.position, clock.elapsedTime, prefersReducedMotion());
  });
  return <mesh geometry={t.geometry} material={t.material} frustumCulled={false} renderOrder={3} />;
}
