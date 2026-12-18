import { describe, expect, it } from 'vitest';
import { CAR } from './car.ts';
import { CHASE, chaseFov, createChase, stepChase, type Chase } from './chase.ts';
import { GRID_POSE, SIGN } from './layout.ts';

const at = (x: number, z: number, heading: number, speed = 0) => ({ x, z, heading, speed });
const DT = 1 / 60;

/**
 * Where a world point lands in normalised device coordinates for a camera at `c` looking at its
 * target with a vertical field of view of `CHASE.fovDeg` and up +Y: x and y from −1 to 1 inside
 * the view, and whether the point is in front of the camera.
 */
function project(c: Chase, aspect: number, px: number, py: number, pz: number) {
  // The camera's forward, right and up vectors.
  let fx = c.targetX - c.x;
  let fy = c.targetY - c.y;
  let fz = c.targetZ - c.z;
  const fl = Math.hypot(fx, fy, fz);
  fx /= fl;
  fy /= fl;
  fz /= fl;
  // right = forward × up(0,1,0)
  let rx = -fz;
  let rz = fx;
  const rl = Math.hypot(rx, rz);
  rx /= rl;
  rz /= rl;
  // up = right × forward
  const ux = -rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy;
  const dx = px - c.x;
  const dy = py - c.y;
  const dz = pz - c.z;
  const depth = dx * fx + dy * fy + dz * fz;
  const side = dx * rx + dz * rz;
  const height = dx * ux + dy * uy + dz * uz;
  const t = Math.tan(((CHASE.fovDeg / 2) * Math.PI) / 180);
  return { x: side / depth / (t * aspect), y: height / depth / t, inFront: depth > 0 };
}

describe('chase camera', () => {
  it('stands behind a car at rest and looks the way it faces', () => {
    const c = stepChase(createChase(), at(0, 0, 0), 16 / 9, DT, false, CAR.maxSpeed);
    expect(c.x).toBeCloseTo(0, 6);
    expect(c.z).toBeCloseTo(-CHASE.back, 6);
    expect(c.y).toBeCloseTo(CHASE.up, 6);
    expect(c.targetZ).toBeCloseTo(CHASE.ahead, 6);
    expect(c.targetY).toBe(CHASE.targetY);
  });

  it('drops back with speed and sits higher and further back on a portrait window', () => {
    const fast = stepChase(
      createChase(),
      at(0, 0, 0, CAR.maxSpeed),
      16 / 9,
      DT,
      false,
      CAR.maxSpeed,
    );
    expect(fast.z).toBeCloseTo(-(CHASE.back + CHASE.backPerSpeed), 6);
    const tall = stepChase(createChase(), at(0, 0, 0), 0.46, DT, false, CAR.maxSpeed);
    expect(tall.z).toBeCloseTo(-CHASE.back * CHASE.portraitBack, 6);
    expect(tall.y).toBeCloseTo(CHASE.up * CHASE.portraitUp, 6);
  });

  it('follows a turn lazily, and crosses ±π the short way', () => {
    const c = stepChase(createChase(), at(0, 0, Math.PI - 0.1), 16 / 9, DT, false, CAR.maxSpeed);
    stepChase(c, at(0, 0, -Math.PI + 0.1), 16 / 9, DT, false, CAR.maxSpeed);
    // Moved toward the new heading through π, not back round through 0.
    expect(Math.abs(c.yaw)).toBeGreaterThan(Math.PI - 0.1);
    for (let i = 0; i < 120; i++)
      stepChase(c, at(0, 0, -Math.PI + 0.1), 16 / 9, DT, false, CAR.maxSpeed);
    expect(c.yaw).toBeCloseTo(-Math.PI + 0.1, 3);
  });

  it('keeps its yaw when the car reverses', () => {
    const c = stepChase(createChase(), at(0, 0, 0), 16 / 9, DT, false, CAR.maxSpeed);
    for (let i = 0; i < 60; i++)
      stepChase(c, at(0, -i * 0.05, 0, -3), 16 / 9, DT, false, CAR.maxSpeed);
    expect(c.yaw).toBeCloseTo(0, 6);
  });

  it('places itself outright under reduced motion', () => {
    const c = stepChase(createChase(), at(0, 0, 0), 16 / 9, DT, true, CAR.maxSpeed);
    stepChase(c, at(10, 0, Math.PI / 2), 16 / 9, DT, true, CAR.maxSpeed);
    expect(c.yaw).toBe(Math.PI / 2);
    expect(c.x).toBeCloseTo(10 - CHASE.back, 6);
    expect(c.z).toBeCloseTo(0, 6);
  });

  it('shows the whole name sign from the grid, on a phone and on a wide screen', () => {
    // The sign's whole extent: two lines of seven-cube letters with a gap of two pitches between
    // them, 48.6 m wide (the widest line). Every lit cube lies inside this.
    const halfWidth = 48.6 / 2;
    const height = (7 * 2 + SIGN.lineGap) * SIGN.pitch;
    for (const aspect of [0.46, 16 / 9]) {
      const c = stepChase(
        createChase(),
        { ...GRID_POSE, speed: 0 },
        aspect,
        DT,
        false,
        CAR.maxSpeed,
      );
      for (const sx of [-1, 1]) {
        for (const y of [SIGN.baseY, SIGN.baseY + height]) {
          for (const dz of [-SIGN.cube / 2, SIGN.cube / 2]) {
            const p = project(c, aspect, SIGN.x + sx * halfWidth, y, SIGN.z + dz);
            expect(p.inFront).toBe(true);
            expect(Math.abs(p.x)).toBeLessThan(0.95);
            expect(Math.abs(p.y)).toBeLessThan(0.95);
          }
        }
      }
    }
  });

  it('rises with a car in the air by a share of its height, and keeps it in the frame', () => {
    const ground = stepChase(createChase(), at(0, 0, 0, 20), 16 / 9, DT, false, CAR.maxSpeed);
    const up = stepChase(
      createChase(),
      { ...at(0, 0, 0, 20), y: 1.3 },
      16 / 9,
      DT,
      false,
      CAR.maxSpeed,
    );
    expect(up.y - ground.y).toBeCloseTo(1.3 * CHASE.liftCamera, 6);
    expect(up.targetY - ground.targetY).toBeCloseTo(1.3 * CHASE.liftTarget, 6);
    expect(up.x).toBe(ground.x);
    expect(up.z).toBe(ground.z);
    // The car's roof, 1.2 m over its wheels, is still inside the view at the top of the arc.
    const roof = project(up, 16 / 9, 0, 1.3 + 1.2, 0);
    expect(Math.abs(roof.y)).toBeLessThan(0.8);
  });

  it('widens a little under a boost, comes back after, and holds still under reduced motion', () => {
    let fov: number = CHASE.fovDeg;
    for (let i = 0; i < 120; i++) fov = chaseFov(fov, 1, DT, false);
    expect(fov).toBeCloseTo(CHASE.fovDeg + CHASE.boostFov, 1);
    const first = chaseFov(CHASE.fovDeg, 1, DT, false);
    expect(first - CHASE.fovDeg).toBeLessThan(0.5);
    for (let i = 0; i < 120; i++) fov = chaseFov(fov, 0, DT, false);
    expect(fov).toBeCloseTo(CHASE.fovDeg, 1);
    expect(chaseFov(CHASE.fovDeg + 3, 1, DT, true)).toBe(CHASE.fovDeg);
  });
});
