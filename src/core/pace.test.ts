import { describe, expect, it } from 'vitest';
import { CAR, type Body, type CarInput } from './car.ts';
import { steerToward } from './driver.ts';
import { BOOST_STRIPS, GRID_POSE, JUMP_RAMPS, WORLD, landingStation, surfaceAt } from './layout.ts';
import { FAST_LINE_REACH, fastLineAt } from './lines.ts';
import { PACE, createPace, leadersFor, paceCap, stepPace } from './pace.ts';
import { advance, createSim, placeSim, type Sim } from './sim.ts';
import { lateralOf, nearestOnTrack, poseAt, trackLength } from './track.ts';
import { TRAITS, traitsFor } from './traits.ts';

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

/** One frame of a two-car race: what each car was doing and where. */
interface RaceFrame {
  t: number;
  roles: [string, string];
  sides: [number, number];
  offsets: [number, number];
  splits: [number, number];
  /** Metres the second car is ahead of the first along the lap. */
  lead: number;
  clear: number;
  grass: boolean;
  cools: [number, number];
}

/**
 * Two AI cars with traits `fast` and `slow`, the faster `back` metres behind on the fast line at
 * `startAt` of the lap, both rolling at 20 m/s (the `ra3` prototype's pair).
 */
function race(fast: number, slow: number, startAt: number, back: number, seconds: number) {
  const n = near();
  const cars = [
    [slow, startAt * trackLength],
    [fast, startAt * trackLength - back],
  ].map(([i, s]) => {
    const sim = createSim(WORLD, surfaceAt, poseAt(s!, pose()), JUMP_RAMPS, BOOST_STRIPS);
    const traits = traitsFor(i!);
    sim.topScale = traits.top;
    sim.state.speed = 20;
    const input: CarInput = { throttle: 0, steer: 0 };
    return { sim, pace: createPace(traits), input, covered: 0, last: 0 };
  });
  const bodies = cars.map(() => still(0, 0));
  const write = (k: number) => {
    const { x, z, heading, speed } = cars[k]!.sim.state;
    Object.assign(bodies[k]!, {
      x,
      z,
      vx: Math.sin(heading) * speed,
      vz: Math.cos(heading) * speed,
    });
  };
  cars.forEach((c, k) => {
    write(k);
    c.last = nearestOnTrack(c.sim.state.x, c.sim.state.z, n).along;
  });
  cars[1]!.covered = -back;
  const scratch: Body[] = [];
  const frames: RaceFrame[] = [];
  for (let t = 0; t < seconds; t += DT) {
    cars.forEach((c, k) =>
      stepPace(c.pace, c.sim.state, [], DT, c.input, leadersFor(k, bodies, scratch), bodies[k]),
    );
    let grass = false;
    cars.forEach((c, k) => {
      advance(c.sim, c.input, DT);
      write(k);
      nearestOnTrack(c.sim.state.x, c.sim.state.z, n);
      let moved = n.along - c.last;
      if (moved < -trackLength / 2) moved += trackLength;
      if (moved > trackLength / 2) moved -= trackLength;
      c.covered += moved;
      c.last = n.along;
      if (c.sim.surface === 'grass') grass = true;
    });
    const [a, b] = cars as [(typeof cars)[0], (typeof cars)[0]];
    frames.push({
      t,
      roles: [a.pace.role, b.pace.role],
      sides: [a.pace.side, b.pace.side],
      offsets: [a.pace.offset, b.pace.offset],
      splits: [a.pace.split, b.pace.split],
      lead: b.covered - a.covered,
      clear:
        Math.hypot(a.sim.state.x - b.sim.state.x, a.sim.state.z - b.sim.state.z) - 2 * CAR.radius,
      grass,
      cools: [a.pace.cool, b.pace.cool],
    });
  }
  return frames;
}

describe("the other car's pace rule", () => {
  it('laps on the fast line with nothing in the way, faster than the centre line, on the tarmac', () => {
    const r = drive(simAt(0.5), [], 75);
    // The centre line took 21.5 s a lap; the fast line about 20.7 s, after a first lap from
    // the centre line that joins it at passing speed before the first ramp.
    expect(r.laps).toBeGreaterThan(3.5);
    expect(r.grass).toBe(0);
    expect(r.worstLateral).toBeLessThan(FAST_LINE_REACH + 0.3);
  });

  it('gives each AI car its own top speed, cornering and braking, the same every visit', () => {
    const all = [0, 1, 2, 3].map(traitsFor);
    expect(traitsFor(2)).toEqual(all[2]);
    for (const t of all)
      for (const f of [t.top, t.corner, t.brake]) {
        expect(Math.abs(f - 1)).toBeLessThanOrEqual(TRAITS.spread);
      }
    expect(new Set(all.map((t) => t.top)).size).toBe(4);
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
    // Far ahead, which is also how a car more than half a lap behind reads: free.
    expect(paceCap(visitor + 200, visitor, 20, true)).toBe(Infinity);
    // The visitor not driving, or slow: free.
    expect(paceCap(visitor + 30, visitor, 20, false)).toBe(Infinity);
    expect(paceCap(visitor + 30, visitor, PACE.drivingAbove, true)).toBe(Infinity);
  });

  it('between attacks, follows an AI car ahead at the standoff gap and stays on its line', () => {
    // The leader drives the fast line at 10 m/s from 0.25 of the lap, then stops dead.
    const leader = still(0, 0);
    let leaderAt = 0.25 * trackLength;
    const sim = simAt(0.25 - 40 / trackLength);
    sim.state.speed = 20;
    const pace = createPace();
    // Cooling down after a failed pass, so it does not attack.
    pace.cool = Infinity;
    const input: CarInput = { throttle: 0, steer: 0 };
    const p = pose();
    const n = near();
    let minClear = Infinity;
    let worstOffset = 0;
    let worstSplit = 0;
    let gapAt10 = 0;
    for (let t = 0; t < 20; t += DT) {
      const v = t < 10 ? 10 : 0;
      leaderAt += v * DT;
      poseAt(leaderAt, p);
      const lat = fastLineAt(leaderAt);
      Object.assign(leader, {
        x: p.x - Math.cos(p.heading) * lat,
        z: p.z + Math.sin(p.heading) * lat,
        vx: Math.sin(p.heading) * v,
        vz: Math.cos(p.heading) * v,
      });
      stepPace(pace, sim.state, [], DT, input, [leader]);
      advance(sim, input, DT);
      minClear = Math.min(minClear, clearOf(sim, leader));
      worstOffset = Math.max(worstOffset, Math.abs(pace.offset));
      worstSplit = Math.max(worstSplit, pace.split);
      if (Math.abs(t - 10) < DT / 2)
        gapAt10 = leaderAt - nearestOnTrack(sim.state.x, sim.state.z, n).along;
    }
    // Held near the standoff gap at the leader's speed, then stopped behind it, on its line.
    // At 10 m/s it keeps the standoff plus its time gap.
    expect(gapAt10).toBeGreaterThan(PACE.standoff - 1.5);
    expect(gapAt10).toBeLessThan(PACE.standoff + PACE.followTime * 10 + 3);
    expect(sim.state.speed).toBeLessThan(0.5);
    expect(minClear).toBeGreaterThan(3);
    expect(worstOffset).toBe(0);
    // It stays on the fast line behind it.
    expect(worstSplit).toBe(0);
  });

  it('starts four cars from the grid behind the visitor and the camera, one behind another', () => {
    // GR's slots: metres behind the grid and right of the centre line; released 0.3 s apart.
    const slots = [
      [26, 1.8],
      [34, -1.8],
      [42, 1.8],
      [50, -1.8],
    ] as const;
    const n = near();
    const g = nearestOnTrack(GRID_POSE.x, GRID_POSE.z, n).along;
    const alongOf = (b: Body) => nearestOnTrack(b.x, b.z, n).along;
    for (const aspect of [0.46, 16 / 9]) {
      const s = landingStation({ aspect });
      const blockers = [still(GRID_POSE.x, GRID_POSE.z), still(s.position[0], s.position[2], 0.6)];
      const starts = slots.map(([behind, side]) => {
        const q = poseAt(g - behind, pose());
        return {
          x: q.x - Math.cos(q.heading) * side,
          z: q.z + Math.sin(q.heading) * side,
          heading: q.heading,
        };
      });
      const cars = starts.map((q) => ({
        sim: createSim(WORLD, surfaceAt, q, JUMP_RAMPS, BOOST_STRIPS),
        pace: createPace(),
        input: { throttle: 0, steer: 0 } as CarInput,
      }));
      const bodies = starts.map((q) => still(q.x, q.z));
      const scratch: Body[] = [];
      let minClear = Infinity;
      let closestAlong = Infinity;
      let grass = 0;
      let lastPast = Infinity;
      for (let t = 0; t < 30; t += DT) {
        cars.forEach((c, i) => {
          if (t < i * 0.3) return placeSim(c.sim, starts[i]!);
          stepPace(c.pace, c.sim.state, blockers, DT, c.input, leadersFor(i, bodies, scratch));
          advance(c.sim, c.input, DT);
          const { x, z, heading, speed } = c.sim.state;
          Object.assign(bodies[i]!, {
            x,
            z,
            vx: Math.sin(heading) * speed,
            vz: Math.cos(heading) * speed,
          });
          if (c.sim.surface === 'grass') grass++;
          for (const b of blockers) minClear = Math.min(minClear, clearOf(c.sim, b));
        });
        for (let i = 0; i < 4; i++)
          for (let j = i + 1; j < 4; j++) {
            const a = bodies[i]!;
            const b = bodies[j]!;
            minClear = Math.min(minClear, Math.hypot(a.x - b.x, a.z - b.z) - 2 * CAR.radius);
            let d = Math.abs(alongOf(a) - alongOf(b));
            d = Math.min(d, trackLength - d);
            if (t > j * 0.3) closestAlong = Math.min(closestAlong, d);
          }
        // The last car is past the visitor's car once it is beyond the grid, short of half a lap.
        const last = alongOf(bodies[3]!) - g;
        const wrapped = last < -trackLength / 2 ? last + trackLength : last;
        if (lastPast === Infinity && wrapped > 2 * CAR.radius && wrapped < trackLength / 2)
          lastPast = t;
      }
      expect(minClear).toBeGreaterThan(0.5);
      expect(grass).toBe(0);
      // Never two side by side.
      expect(closestAlong).toBeGreaterThan(5);
      // Each keeps a time gap to the one ahead and reaches the ramp before the grid lined up.
      expect(lastPast).toBeLessThan(8);
    }
  });

  it('races a slower AI car: pulls into a lane, eased, while it takes the other, passes and rejoins the fast line', () => {
    const frames = race(3, 0, 0.25, 25, 16);
    const at = (role: string) => frames.find((f) => f.roles[1] === 'attack' && f.roles[0] === role);
    const defending = at('defend')!;
    expect(defending).toBeDefined();
    // The two lanes, one each.
    expect(defending.sides[1]).not.toBe(0);
    expect(defending.sides[0]).toBe(-defending.sides[1]);
    const inLanes = frames.find(
      (f) => f.roles[0] === 'defend' && f.splits[1] === 1 && f.splits[0] === 1,
    )!;
    expect(inLanes.offsets[1]).toBeCloseTo(defending.sides[1] * PACE.offset);
    expect(inLanes.offsets[0]).toBeCloseTo(defending.sides[0] * PACE.offset);
    // The attacker's blend onto its lane is eased over the racing time, not a jump.
    let worstStep = 0;
    for (let k = 1; k < frames.length; k++)
      if (frames[k]!.roles[1] === 'attack')
        worstStep = Math.max(worstStep, Math.abs(frames[k]!.splits[1] - frames[k - 1]!.splits[1]));
    expect(worstStep).toBeLessThanOrEqual(DT / PACE.raceSplitTime + 1e-9);
    // It gets by, with room, on the tarmac, and both go back to the fast line.
    const last = frames.at(-1)!;
    expect(last.lead).toBeGreaterThan(PACE.clearBehind);
    expect(Math.min(...frames.map((f) => f.clear))).toBeGreaterThan(2);
    expect(frames.some((f) => f.grass)).toBe(false);
    const over = frames.findIndex((f) => f.lead > 0 && f.roles[1] === 'free');
    const back = frames.find((f, i) => i > over && f.splits[1] === 0)!;
    expect(back.t - frames[over]!.t).toBeLessThan(2);
  });

  it('gives up a pass it cannot make, drops back, and waits longer before the next', () => {
    const frames = race(1, 0, 0.5, 12, 40);
    const k = frames.findIndex((f) => f.roles[1] === 'back');
    expect(k).toBeGreaterThan(0);
    // Dropped back: free again only once the standoff behind, with no contact on the way.
    const freed = frames.findIndex((f, i) => i > k && f.roles[1] === 'free');
    expect(-frames[freed]!.lead).toBeGreaterThanOrEqual(PACE.standoff - 0.5);
    expect(Math.min(...frames.map((f) => f.clear))).toBeGreaterThan(1);
    expect(frames[freed]!.cools[1]).toBeCloseTo(PACE.coolAfterBack, 1);
    // Each failure in a row makes the next wait longer.
    const waits = frames
      .filter((f, i) => i > 0 && f.cools[1] > frames[i - 1]!.cools[1] + 0.5)
      .map((f) => f.cools[1]);
    expect(waits.length).toBeGreaterThanOrEqual(2);
    expect(waits[1]).toBeGreaterThan(waits[0]!);
    // It is still behind.
    expect(frames.at(-1)!.lead).toBeLessThan(0);
  });
});
