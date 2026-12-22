# 14. The other car gives way and is never pushed

- Status: accepted; the count, the start and the cars' treatment of each other are changed by [ADR 15](0015-a-grid-of-five.md); giving way and holding back for the visitor are replaced by racing in [ADR 16](0016-the-ai-cars-race.md)
- Date: 2026-12-18

## Context

An empty circuit looks like a stage set. A second car lapping it, taking the boost strips and the ramps, makes it look used and gives the visitor something to follow. It must never become a game: no one wins, nothing is timed, and a visitor who only came to read a resume must never be blocked, bumped about or made to wait for it.

## Options

- **A car on a rail.** A fixed path and a speed. Cheap and exactly repeatable, but it cannot give way, so it would drive through the visitor's car or stand on top of it, and it would not take the ramps and boost strips as the real car does.
- **A physics engine.** Two bodies that push each other. Realistic, but a large dependency (ADR 3), and the visitor's car would be knocked about and could be pinned: the opposite of the car's promise (ADR 5).
- **The real car model, steered by a rule.** The other car has its own simulation, the same as the visitor's, and a small driver that follows the center line and looks ahead.

## Decision

- **The other car drives the real model** (`core/sim.ts`), steered by `core/pace.ts`. Its boost, jumps and brake light come from the model, with no code of their own.
- **It gives way; the visitor never has to.** It follows the center line and slows for bends so its line holds. When something is on the road ahead it slows, moves to the side with room, passes and returns; when it cannot pass, or something is driving onto the road ahead and would get there first (the visitor leaving the garage), it stops short and waits. Tested on the real track with a car parked at a hundred places across the road, with the visitor leaving the garage at any moment, and with the visitor setting off from the grid as it comes in behind it and as it passes: no contact, and it never leaves the tarmac.
- **What it gives way to:** the visitor's car, and the camera while the camera is lower than 4 m, because the landing's view and the places' views can stand on or beside the road. The chase camera is higher and is passed under.
- **If they touch anyway, it is a nudge, and only the visitor's car moves** (`bumpCar`, with `Sim.other`). The visitor's car is pushed out of the other's circle and loses only the speed at which the two were closing, so a tap from behind matches speeds and a touch side by side costs nothing. The other car is never pushed, and after a touch it holds still for 0.6 s. While the visitor's car is held by the landing or a visit it cannot be moved at all.
- **Pace.** While the visitor drives, it holds back a little when ahead (so they can catch it) and when close behind (so it does not sit on their tail); alone, it laps at full pace in about 23 seconds.
- **Where it starts.** It is not there during the opening show. When the show ends, or at once when none plays, it comes in on the center line 50 m of track before the start line, in the bend onto the main straight, behind the landing's camera and out of its view, already rolling at 14 m/s (`OTHER_START` in `core/layout.ts`). It passes the camera and the visitor's car on the grid 3.2 m to the side and is past the grid about three and a half seconds after the show ends, so the visitor sees it come by at once. A start at rest half a lap away was tried first: with the pace rule holding it back while it was ahead, a driving visitor took laps to catch it. A start from the grid was also tried: its slot overlapped the visitor's car on the screen at 16:9.
- **No timing, no name, no text.** It is "the other car": there is no lap time for it, no comparison with the visitor's, no label. The page is a resume, and a second car is scenery that moves. It is a second dot on the mini-map and nothing more.
- **It is off in an automated browser** and under reduced motion, so the browser tests are not exposed to a car that crosses the road. The address once had options to turn it on and off; with one default experience for every visitor they are gone, and a test that needs the cars hides `navigator.webdriver` instead.

## Consequences

- One more simulation, a second car's draw calls (the car's body, wheels and shadow, in the mirror's picture too) and a second dot on the map: measured in `docs/performance.md`.
- The rule is a small piece of pure code with its own tests, and it can be tuned without touching the car's model.
- The other car is the visitor's car with different paint, so a change to the handling changes both.
