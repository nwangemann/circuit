# 19. The guided lap, the idle view and the jump's replay may hold the view

- Status: accepted
- Date: 2026-12-19
- Changes a rule of ADR 4: while driving, only the chase camera moves the view and only the simulation moves the car.

## Context

Three features need something other than the visitor's hands or the chase camera. The guided lap drives the car round by itself so a visitor can see every work without steering. The idle view takes the landing over after 25 seconds without input and follows the AI cars from beside the track. The first jump of a visit is seen from low beside the ramp, slowed for the whole flight and a moment after.

## Options

- **Keep the rule and fake the input.** The guided lap could press keys through the input layer, but the cameras still have to leave the chase view, so the rule breaks anyway.
- **A second camera and a second car.** Duplicates the scene or the simulation for a few seconds of use.
- **Name the exceptions.** The simulation and the director stay the only things that move the car and the view; each exception is a mode with a clear owner, a start and an end.

## Decision

The rule becomes: while driving, the simulation moves the car and the chase camera moves the view, except in three modes, each held by the state in `src/state/tour.ts`.

- **The guided lap** (`tour.on`): the `Driver` replaces the visitor's input with a pace (`core/tour.ts`) that holds 16 m/s round one lap, and the director cuts between shots placed for each work (`core/tourCams.ts`). It ends when the visitor presses a driving key, leaves Drive or presses Escape. The lap timer does not run. On a phone-shaped window most shots are the chase view instead (`kindFor`, `chaseOnPhone`, `PHONE_ASPECT`), because a fixed shot there leaves the car too small.
- **The idle view** (`tour.idle`): on the landing only, after 25 seconds without input, the director follows a path of trackside shots aimed at the nearest AI car. Any input hands the view back to the station and the director travels there. It is off for reduced motion and when no AI car is in the scene.
- **The jump's replay** (`tour.hero`, `core/hero.ts`): the first time the visitor's car leaves a ramp, the world's time runs at 0.4 of full speed for the whole flight (at most 2.5 s), then eases back to full speed over a 0.9 s hold after the landing, with the ramp camera still in place (`timeScale` in `src/state/tour.ts`; the AI cars multiply their frame time by it, the car's own speed is not scaled so the sound does not jump) and the director uses a low camera beside the ramp. The window closes early if the route changes or a guided lap starts.

The simulation is never faked: in each mode the car's motion is still the one model of `core/car.ts` at its fixed step.

## Consequences

- Each mode has a flag in the tour store and a place in the director's order; a new mode must add both. Reduced motion turns the guided lap, the idle view and the replay off.
- The camera's cuts in these modes are not eased, apart from the idle view's blend back to the station.
- The tests of the director still hold the chase camera and the stations to their rules; the modes are checked by `core/tour.test.ts`, `core/tourCams.test.ts`, `core/hero.test.ts` and `e2e/lap.spec.ts`.
