# 15. A grid of five

- Status: accepted; "AI cars never pass each other" is replaced by racing in [ADR 16](0016-the-ai-cars-race.md)
- Date: 2026-12-18
- Changes parts of [ADR 14](0014-the-other-car.md): how many cars there are, where they start, and how they treat each other. The rest of ADR 14 holds for every AI car.

## Context

One other car (ADR 14) made the circuit look used, but a single car comes by only every twenty-odd seconds, and the opening show ends on an empty grid. A small field of cars reads as a circuit at a glance. The cars must still be scenery: no race, no timing, no names, and a visitor who only came to read the resume must never be blocked or made to wait.

## Options

- **Keep one car.** Cheapest, but the circuit still looks empty for most of a lap.
- **Cars on a rail, or a convoy that moves as one.** Cheap, but they could not give way to the visitor, which ADR 14 rules out.
- **Four AI cars, each with its own simulation and the same rule, plus a rule for following one another.** About three times the work of one car each frame, and more draw calls.

## Decision

- **Four AI cars** (`OTHER_CARS.count`), each the visitor's model in its own livery (`AI_LIVERIES` in `core/livery.ts`), each with its own `Sim` and `Pace`, stepped in order every frame.
- **They start from the grid.** For the show they stand on painted slots behind the visitor's car: two staggered columns 26 to 50 m back along the lap, behind the boost strip and the ramp, out of the landing's resting view. A slot nearer than that would stand between the resting camera and the visitor's car, and a slot on the strip or the ramp would put a car on a boost or a slope at rest. A slot ahead of the visitor's car was tried first and was hidden behind its rear wing.
- **They set off as a ripple once the camera has arrived:** the first 0.8 s after the camera settles, each next one 0.3 s after the one in front. They pass the visitor's car within a few seconds of the resting view. A skipped show, or a page opened anywhere else, lets them go from the slots at once; the Showcase replay puts them back on the slots.
- **AI cars never pass each other.** Behind another AI car, a car follows on that car's line, keeps `PACE.standoff` back and matches its speed (`leadersFor` and the follow cap in `core/pace.ts`). Only the car behind gives way, so two cars never wait for each other, and a car moves out only to pass the visitor's car or the low camera, so there are never three abreast. Each car keeps its own pace limits, so the pack holds back and the visitor can catch it.
- **Liveries.** Orange with violet trim, acid yellow with plum, ultraviolet with glowing chartreuse trim, and raspberry-magenta with glowing gold. Each body is far from the visitor's teal and from the others in colour, including under simulated red-green colour blindness, so the cars and their mini-map dots can be told apart. None copies a real team's colours. A livery's `finish` sets how much of the sky its body mirrors and how much its trim glows, on the existing materials, with no new draw call.
- **The names stay neutral:** "AI cars" in code and docs, `?others=0..4` in the address (`?other=on` means four, `?other=off` none).

## Consequences

- Four simulations and four cars' draw calls instead of one; `docs/performance.md` has the figures.
- A visitor setting off from the grid at full speed, without steering, can run into the back of the pack while it is still slow from its standing start. Steering round it is easy, and the touch is the same harmless nudge as in ADR 14.
- The descent of the show passes above the slots too high for the cars to be in frame; the cars are seen when they come past the visitor's car.
