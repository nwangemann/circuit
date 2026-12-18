import { wrapAngle } from './car.ts';
import { ROOM, TURNTABLE } from './garage.ts';
import { START_POSE } from './layout.ts';

/**
 * The garage crew's motion (docs/world.md, "The garage"), as numbers: three small figures that
 * work round the car while it stands in its box, and stand at the walls when it does not. Pure
 * TypeScript; everything is in the garage's own frame (`core/garage.ts`), where the car's box is
 * at (0, `TURNTABLE.z`).
 */
export const CREW = {
  height: 1.05,
  radius: 0.3,
  walk: 2.2,
  stride: 0.5,
  hop: 0.12,
  squash: 0.08,
  carKeep: 1.6,
  apart: 0.7,
  parkWithin: 0.4,
  parkTurn: 0.2,
  parkSpeed: 0.3,
  settle: 0.6,
  cheerWithin: 25,
  cheerSpeed: 2,
  turnRate: 8,
  arrive: 0.05,
} as const;

export type Gesture = 'idle' | 'walk' | 'turn' | 'check' | 'cheer';

/** A place a member stands: where, and the point it faces there (none: it faces the car). */
export interface CrewSpot {
  x: number;
  z: number;
  faces?: readonly [number, number];
}

export const CREW_SPOTS = {
  homeA: { x: -6.6, z: -2.5 },
  homeB: { x: 6.6, z: -3.5 },
  homeC: { x: -6.6, z: 5.9 },
  wheel1: { x: -1.75, z: 3.05, faces: [-0.88, 3.05] },
  wheel2: { x: -1.75, z: 0.95, faces: [-0.86, 0.95] },
  wheel3: { x: 1.75, z: 3.05, faces: [0.88, 3.05] },
  wheel4: { x: 1.75, z: 0.95, faces: [0.86, 0.95] },
  wing: { x: -1.9, z: 4.6, faces: [-0.9, 3.85] },
  rear: { x: 0.6, z: -0.7, faces: [0, 0.55] },
} as const satisfies Record<string, CrewSpot>;

export type SpotName = keyof typeof CREW_SPOTS;

export interface RouteStep {
  spot: SpotName;
  seconds: number;
  gesture: Gesture;
}

/** One member's loop while working, its home, and the step it starts on. */
export interface CrewRoute {
  home: SpotName;
  start: number;
  steps: readonly RouteStep[];
}

export const CREW_ROUTES: readonly CrewRoute[] = [
  {
    home: 'homeA',
    start: 0,
    steps: [
      { spot: 'wheel2', seconds: 4, gesture: 'turn' },
      { spot: 'rear', seconds: 3, gesture: 'check' },
      { spot: 'homeA', seconds: 1.5, gesture: 'idle' },
    ],
  },
  {
    home: 'homeB',
    start: 1,
    steps: [
      { spot: 'wheel3', seconds: 4, gesture: 'turn' },
      { spot: 'wheel4', seconds: 4, gesture: 'turn' },
      { spot: 'homeB', seconds: 1.5, gesture: 'idle' },
    ],
  },
  {
    home: 'homeC',
    start: 0,
    steps: [
      { spot: 'wing', seconds: 3, gesture: 'check' },
      { spot: 'wheel1', seconds: 4, gesture: 'turn' },
      { spot: 'homeC', seconds: 1.5, gesture: 'idle' },
    ],
  },
];

export interface Member {
  x: number;
  z: number;
  heading: number;
  /** The route step it is on, and the seconds left at it (−1: not yet arrived). */
  step: number;
  wait: number;
  /** Metres walked, for the hop. */
  travelled: number;
  gesture: Gesture;
  /** The pose for drawing: lift, share of height taken off (negative stretches), forward lean, twist. */
  y: number;
  squash: number;
  lean: number;
  twist: number;
}

export interface Crew {
  members: Member[];
  /** Seconds the car has been parked in the box. */
  parked: number;
  time: number;
}

/** The car as the crew sees it: its place in the garage's frame, the world heading, and its speed. */
export interface CrewCar {
  x: number;
  z: number;
  heading: number;
  speed: number;
}

const BOX_HEADING = START_POSE.heading;
const BOX_Z = TURNTABLE.z;
const TAU = Math.PI * 2;

function spotOf(name: SpotName): CrewSpot {
  return CREW_SPOTS[name];
}

function atHome(route: CrewRoute): Member {
  const home = spotOf(route.home);
  return {
    x: home.x,
    z: home.z,
    heading: Math.atan2(-home.x, BOX_Z - home.z),
    step: route.start,
    wait: -1,
    travelled: 0,
    gesture: 'idle',
    y: 0,
    squash: 0,
    lean: 0,
    twist: 0,
  };
}

export function createCrew(): Crew {
  return { members: CREW_ROUTES.map(atHome), parked: 0, time: 0 };
}

/** Moves the crew on by `dt` seconds. `car` is in the garage's frame (heading: the world's). */
export function stepCrew(crew: Crew, car: CrewCar, dt: number, reduced: boolean): void {
  const { members } = crew;
  crew.time += dt;
  const time = crew.time;

  if (reduced) {
    for (let i = 0; i < members.length; i++) {
      const m = members[i]!;
      const route = CREW_ROUTES[i]!;
      const home = spotOf(route.home);
      m.x = home.x;
      m.z = home.z;
      m.gesture = 'idle';
      m.y = 0;
      m.squash = 0;
      m.lean = 0;
      m.twist = 0;
      m.step = route.start;
      m.wait = -1;
    }
    crew.parked = 0;
    return;
  }

  const parkedNow =
    Math.hypot(car.x, car.z - BOX_Z) <= CREW.parkWithin &&
    Math.abs(wrapAngle(car.heading - BOX_HEADING)) <= CREW.parkTurn &&
    Math.abs(car.speed) < CREW.parkSpeed;
  crew.parked = parkedNow ? crew.parked + dt : 0;
  const working = crew.parked >= CREW.settle;
  const cheering =
    Math.hypot(car.x, car.z - BOX_Z) <= CREW.cheerWithin && Math.abs(car.speed) > CREW.cheerSpeed;

  for (let i = 0; i < members.length; i++) {
    const m = members[i]!;
    const route = CREW_ROUTES[i]!;
    let spot: CrewSpot;
    let step: RouteStep | null = null;
    if (working) {
      step = route.steps[m.step]!;
      spot = spotOf(step.spot);
    } else {
      spot = spotOf(route.home);
      m.step = route.start;
      m.wait = -1;
    }

    // Move toward the target.
    const dx = spot.x - m.x;
    const dz = spot.z - m.z;
    const dist = Math.hypot(dx, dz);
    let moving = false;
    if (dist > CREW.arrive) {
      const move = Math.min(dist, CREW.walk * dt);
      m.x += (dx / dist) * move;
      m.z += (dz / dist) * move;
      m.travelled += move;
      moving = true;
      // Turn toward the way it goes.
      turnToward(m, Math.atan2(dx, dz), dt);
    }

    // Gesture, and the route's clock once it has arrived.
    if (moving) {
      m.gesture = 'walk';
    } else if (step) {
      if (m.wait < 0) m.wait = step.seconds;
      m.gesture = step.gesture;
      m.wait -= dt;
      if (m.wait <= 0) {
        m.step = (m.step + 1) % route.steps.length;
        m.wait = -1;
      }
    } else {
      m.gesture = cheering ? 'cheer' : 'idle';
    }

    if (!moving) {
      const fx = spot.faces ? spot.faces[0] : car.x;
      const fz = spot.faces ? spot.faces[1] : car.z;
      turnToward(m, Math.atan2(fx - m.x, fz - m.z), dt);
    }
  }

  // Keep out of the car's way, then keep apart, then inside the room.
  for (let i = 0; i < members.length; i++) {
    const m = members[i]!;
    const ox = m.x - car.x;
    const oz = m.z - car.z;
    const d = Math.hypot(ox, oz);
    if (d < CREW.carKeep) {
      if (d > 1e-6) {
        m.x = car.x + (ox / d) * CREW.carKeep;
        m.z = car.z + (oz / d) * CREW.carKeep;
      } else {
        m.z = car.z + CREW.carKeep;
      }
    }
  }
  for (let i = 0; i < members.length; i++) {
    for (let j = i + 1; j < members.length; j++) {
      const a = members[i]!;
      const b = members[j]!;
      const ox = b.x - a.x;
      const oz = b.z - a.z;
      const d = Math.hypot(ox, oz);
      if (d < CREW.apart) {
        const push = (CREW.apart - d) / 2;
        const ux = d > 1e-6 ? ox / d : 1;
        const uz = d > 1e-6 ? oz / d : 0;
        a.x -= ux * push;
        a.z -= uz * push;
        b.x += ux * push;
        b.z += uz * push;
      }
    }
  }
  for (const m of members) {
    const edge = ROOM.halfX - 0.4;
    m.x = Math.max(-edge, Math.min(edge, m.x));
    m.z = Math.max(ROOM.backZ + 0.4, Math.min(ROOM.frontZ - 0.4, m.z));
  }

  // The pose for drawing.
  for (let i = 0; i < members.length; i++) {
    const m = members[i]!;
    switch (m.gesture) {
      case 'walk': {
        m.y = CREW.hop * Math.abs(Math.sin((Math.PI * m.travelled) / CREW.stride));
        m.squash = -CREW.squash * (m.y / CREW.hop);
        m.lean = 0.15;
        m.twist = 0;
        break;
      }
      case 'turn':
        m.y = 0;
        m.lean = 0.25;
        m.twist = 0.3 * Math.sin(TAU * 1.5 * time);
        m.squash = CREW.squash * 0.5 * (0.5 + 0.5 * Math.sin(TAU * 3 * time));
        break;
      case 'check':
        m.y = 0;
        m.lean = 0.12 + 0.06 * Math.sin(TAU * 0.5 * time);
        m.twist = 0;
        m.squash = 0;
        break;
      case 'cheer': {
        m.y = 1.5 * CREW.hop * Math.abs(Math.sin(TAU * 1.6 * time));
        m.squash = -CREW.squash * (m.y / (1.5 * CREW.hop));
        m.lean = 0;
        m.twist = 0;
        break;
      }
      default:
        m.y = 0;
        m.squash = 0.3 * CREW.squash * Math.sin(TAU * 0.4 * time + i);
        m.lean = 0;
        m.twist = 0;
    }
  }
}

function turnToward(m: Member, target: number, dt: number): void {
  const diff = wrapAngle(target - m.heading);
  const max = CREW.turnRate * dt;
  m.heading = wrapAngle(m.heading + Math.max(-max, Math.min(max, diff)));
}
