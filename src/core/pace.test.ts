import { describe, expect, it } from 'vitest';
import { CAR, type Body, type CarInput } from './car.ts';
import { steerToward } from './driver.ts';
import { BOOST_STRIPS, GRID_POSE, JUMP_RAMPS, WORLD, landingStation, surfaceAt } from './layout.ts';
import { PACE, createPace, paceCap, stepPace } from './pace.ts';
import { advance, createSim, type Sim } from './sim.ts';
import { lateralOf, nearestOnTrack, poseAt, trackLength } from './track.ts';

const DT = 1 / 60;
const near = () => ({ index: 0, distance: 0, along: 0 });
const pose = () => ({ x: 0, z: 0, heading: 0 });

const simAt = (frac: number): Sim =>
  createSim(WORLD, surfaceAt, poseAt(frac * trackLength, pose()), JUMP_RAMPS, BOOST_STRIPS);
const still = (x: number, z: number, r: number = CAR.radius): Body => ({
  on: true,
  x,
  z,
  vx: 0,
  vz: 0,
  r,
});
const clearOf = (sim: Sim, b: Body) =>
  Math.hypot(b.x - sim.state.x, b.z - sim.state.z) - b.r - CAR.radius;

interface Result {
  laps: number;
  worstLateral: number;
  grass: number;
  minClear: number;
  /** Along-the-lap gap from the car to the first blocker, at the end. */
  endGap: number;
  endSpeed: number;
  longestStop: number;
}

/** Drives the pace rule against fixed blockers for `seconds`. */
function drive(sim: Sim, blockers: Body[], seconds: number): Result {
  const pace = createPace();
  const input: CarInput = { throttle: 0, steer: 0 };
  const n = near();
  let last = nearestOnTrack(sim.state.x, sim.state.z, n).along;
  let covered = 0;
  let worstLateral = 0;
  let grass = 0;
  let minClear = Infinity;
  let stopped = 0;
  let longestStop = 0;
  for (let t = 0; t < seconds; t += DT) {
    stepPace(pace, sim.state, blockers, DT, input);
    advance(sim, input, DT);
    nearestOnTrack(sim.state.x, sim.state.z, n);
    let moved = n.along - last;
    if (moved < -trackLength / 2) moved += trackLength;
    if (moved > trackLength / 2) moved -= trackLength;
    covered += moved;
    last = n.along;
    worstLateral = Math.max(worstLateral, Math.abs(lateralOf(sim.state.x, sim.state.z, n)));
    if (sim.surface === 'grass') grass++;
    for (const b of blockers) minClear = Math.min(minClear, clearOf(sim, b));
    stopped = sim.state.speed < 1 ? stopped + DT : 0;
    longestStop = Math.max(longestStop, stopped);
  }
  let endGap = 0;
  const first = blockers[0];
  if (first) {
    const b = nearestOnTrack(first.x, first.z, near()).along;
    endGap = b - nearestOnTrack(sim.state.x, sim.state.z, n).along;
    if (endGap > trackLength / 2) endGap -= trackLength;
    if (endGap < -trackLength / 2) endGap += trackLength;
  }
  return {
    laps: covered / trackLength,
    worstLateral,
    grass,
    minClear,
    endGap,
    endSpeed: sim.state.speed,
    longestStop,
  };
}

/** A blocker `lat` metres right of the centre line at `frac` of the lap. */
function parked(frac: number, lat: number): Body {
  const p = poseAt(frac * trackLength, pose());
  return still(p.x - Math.cos(p.heading) * lat, p.z + Math.sin(p.heading) * lat);
}

describe("the other car's pace rule", () => {
  it('laps three times with nothing in the way and stays near the centre line', () => {
    const r = drive(simAt(0.5), [], 75);
    expect(r.laps).toBeGreaterThan(2.9);
    expect(r.grass).toBe(0);
    expect(r.worstLateral).toBeLessThan(3.5);
  });

  it('stays clear of the car on the grid and the camera at the landing', () => {
    for (const aspect of [0.46, 16 / 9]) {
      const s = landingStation({ aspect });
      const r = drive(
        simAt(0.5),
        [still(GRID_POSE.x, GRID_POSE.z), still(s.position[0], s.position[2], 0.6)],
        60,
      );
      expect(r.minClear).toBeGreaterThan(0.6);
      expect(r.grass).toBe(0);
    }
  });

  it('passes a parked car anywhere across the road without touching it', () => {
    for (const frac of [0.25, 0.5, 0.75])
      for (const lat of [-2, 0, 2]) {
        const r = drive(simAt((frac + 0.5) % 1), [parked(frac, lat)], 20);
        expect(r.minClear).toBeGreaterThan(0.3);
        expect(r.grass).toBe(0);
        // It has gone by: the parked car is now behind it.
        expect(r.endGap).toBeLessThan(0);
      }
  });

  it('stops short of a car it cannot pass and waits', () => {
    const r = drive(simAt(0.75), [parked(0.25, -2.2), parked(0.25, 2.2)], 30);
    expect(r.endSpeed).toBeLessThan(0.5);
    expect(r.endGap).toBeGreaterThan(6);
    expect(r.endGap).toBeLessThan(12);
    expect(r.longestStop).toBeGreaterThan(5);
  });

  it('gives way to the visitor leaving the garage', () => {
    for (const lead of [1.4, 1.6, 2.0, 2.4]) {
      const me = createSim(
        WORLD,
        surfaceAt,
        { x: 102, z: -3, heading: -Math.PI / 2 },
        JUMP_RAMPS,
        BOOST_STRIPS,
      );
      const mine: CarInput = { throttle: 0, steer: 0 };
      const b = still(0, 0);
      const there = nearestOnTrack(70, -3, near()).along;
      const sim = simAt(0);
      const p = poseAt(there - 26 * lead, pose());
      Object.assign(sim.state, { x: p.x, z: p.z, heading: p.heading, speed: 26 });
      const pace = createPace();
      const input: CarInput = { throttle: 0, steer: 0 };
      let min = Infinity;
      for (let t = 0; t < 12; t += DT) {
        mine.throttle = 1;
        mine.steer =
          me.state.x < 78 || me.state.heading !== -Math.PI / 2 ? steerToward(me.state, 70, -80) : 0;
        advance(me, mine, DT);
        b.x = me.state.x;
        b.z = me.state.z;
        b.vx = Math.sin(me.state.heading) * me.state.speed;
        b.vz = Math.cos(me.state.heading) * me.state.speed;
        stepPace(pace, sim.state, [b], DT, input);
        advance(sim, input, DT);
        min = Math.min(min, clearOf(sim, b));
      }
      expect(min).toBeGreaterThan(3);
    }
  });

  it('paces itself to the visitor only while they are driving', () => {
    const visitor = 1000;
    // Ahead of the visitor: held to the catch-up speed.
    expect(paceCap(visitor + 30, visitor, 20, true)).toBe(PACE.aheadCap);
    // Just behind them: held so it does not sit on their tail.
    expect(paceCap(visitor - 20, visitor, 20, true)).toBe(PACE.behindCap);
    // Far behind: free.
    expect(paceCap(visitor - 100, visitor, 20, true)).toBe(Infinity);
    // The visitor not driving, or slow: free.
    expect(paceCap(visitor + 30, visitor, 20, false)).toBe(Infinity);
    expect(paceCap(visitor + 30, visitor, PACE.drivingAbove, true)).toBe(Infinity);
  });
});
