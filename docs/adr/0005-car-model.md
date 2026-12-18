# 5. The car: our own arcade model at a fixed step

- Status: accepted
- Date: 2026-11-27

## Context

The car has to be enjoyable in the first five seconds for someone who did not come to play a game: quick, forgiving, impossible to break. It runs on flat ground inside a rectangle, with a handful of box-shaped obstacles. It must behave the same on a 30 Hz phone and a 144 Hz monitor, and be testable without a browser.

## Options

- **A physics engine** (rigid bodies, a vehicle controller). Realistic weight and collisions, but hundreds of kilobytes, often a WebAssembly download at start-up, and a car that can spin, roll or get stuck: realism this page does not want.
- **Our own arcade model.** A point with a heading and a speed, a turning circle that widens with speed, and circle-against-box collisions.

## Decision

- The car's motion is pure TypeScript in `src/core/car.ts`, with no dependency (ADR 3).
- State is position, heading, speed and steering angle. Each step: the steering eases toward the input; the throttle accelerates, brakes or reverses; grass lowers the top speed gradually; the car turns on a circle whose radius grows with speed; then it is pushed out of any obstacle or boundary it overlaps. What that costs depends on the angle: a glancing touch turns the car along the surface and takes almost no speed, a square hit takes most of it.
- No damage, no spin, no way to get stuck. `R` puts the car back on the grid.
- The simulation advances in fixed steps of 1/120 s whatever the frame rate (`src/core/sim.ts`), with at most twelve steps in one frame, and the picture is interpolated between the last two steps.
- The jump (added 2026-12-18) keeps to this model: the world stays flat and the car's motion over it stays two-dimensional. `src/core/jump.ts` adds only a height for the picture (the ramp's surface, then a ballistic arc from its lip) and the fact that the car is in the air, during which a step takes no steering, throttle or brake and keeps the heading and speed. Collisions do not know about the height. The lap may carry several ramps: the simulation keeps one jump state and meets whichever ramp has the nearest lip, or the one that launched the car while it is in the air.
- The boost (added 2026-12-18) is a timed lift of the tarmac's speed limit, by 30% for two seconds after the car drives over its strip. It changes no other handling number: the turning circle simply goes on widening with speed, and the extra speed comes off at the rate speed does on grass.
- A second car (added 2026-12-18) is a moving circle, a `Body`, and the simulation can be given one (`Sim.other`). In each step, after the car's own step, `bumpCar` moves the visitor's car out of its circle and takes off only the speed at which the two were closing, so a tap from behind matches speeds and a touch side by side costs nothing. The heading does not change, the other body is never moved, and the touch is reported like a solid one.
- A test driver (`src/core/driver.ts`) steers along the centre line at full throttle. A unit test requires it to finish a lap in 22 to 25 seconds without straying more than 3.5 m from the centre line, and another to do the same over the jump and with the boost taken, in 20.5 to 22.4 seconds.

## Consequences

- The same inputs give the same motion at any frame rate, and the whole model is unit-tested in Node.
- Handling is tuned by a few numbers in one object (`CAR`). The drivability test fails if a change to those numbers or to the track makes the circuit undrivable at full throttle; the fix is then to the numbers, not the test.
- Collisions only know circles and boxes on flat ground. A hill or a banked corner would need more than this model; a second car is only a moving circle that pushes the car out (`bumpCar`). The jump's height is not one of these: nothing in the motion depends on it, so the car cannot clear anything by jumping.
