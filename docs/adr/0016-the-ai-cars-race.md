# 16. The AI cars race

- Status: accepted
- Date: 2026-12-18
- Changes parts of [ADR 14](0014-the-other-car.md) and [ADR 15](0015-a-grid-of-five.md): the AI cars no longer give way to the visitor's car or hold back for it, and they pass one another. The rest of both holds: the real car model, the nudge on contact, the grid, the liveries, and no timing, names or text.

## Context

With four cars that follow one another and give way to the visitor (ADR 14, ADR 15), the circuit looked used, but the cars read as polite scenery: a train that never changed order, slowing behind the visitor's car and stopping short of it. A field that holds a racing line, runs side by side and sometimes passes is livelier to drive among, and contact with the visitor's car is already harmless.

## Options

- **Keep giving way.** Safe and settled, but the cars stay a convoy.
- **Scripted passes.** Passes at set places on a timer. Predictable, but they would ignore where the cars are and look staged.
- **A racing rule on the existing driver.** Each car drives a fast line, the cars differ a little in pace, and a car that is faster than the one ahead pulls into a lane beside it to pass while that car takes the other lane.

## Decision

- **A fast line** (`core/lines.ts`): wide into a bend, at the apex inside, wide out, found once at load by evening out the center line's curvature within ±3.8 m of it. Bend speeds come from the line the car drives, so a car corners faster on it. Round each jump it runs parallel to the road from 25 m before the ramp to past the longest landing, so a car in the air, which cannot steer, flies along the road.
- **Two lanes** 3.2 m either side of the center line. When something is near, a car blends from the fast line onto a lane and back, eased over 0.8 s, or 1.4 s while racing.
- **Small differences between the cars** (`core/traits.ts`): seeded top speed, cornering and braking, each within 4% of the visitor's car. Gaps open and close by themselves.
- **Racing one another.** A car that closes on the car ahead first follows it on the fast line, at 9 m plus 0.35 s of its own speed. It goes for a pass when closing or after following a while: it closes to 5 m, pulls into a lane and publishes which car it is chasing and which lane it took. The car ahead takes the other lane and holds it, without squeezing or braking, until the attacker is clear in front or has dropped back. The attacker takes the lane away from a car ahead that is still off the center line, otherwise the inside of the next bend. Not alongside after 5 s, or alongside for 2 s without gaining, it drops back to the follow gap and waits 2 s before the next try on that car, then 6, then 18. At a 4% spread most attempts end that way: passes happen, but rarely. This was chosen over wider differences, which made passes more frequent but the field string out.
- **No racing near a ramp.** No attack, defense or close following within 40 m of a lip, and a car in a lane reaches each lip below take-off speed: from a lane, a jump would land it off the road where the lane bends.
- **The visitor's car is passed, not raced.** It is not a defender and has no lane: an AI car takes the line with most room past it and keeps its speed while that line has room. With ample room on the fast line it does not leave it. The AI cars no longer hold back to let the visitor catch them or keep off their tail. A race between two AI cars neither starts nor continues while something to pass is ahead of them.
- **Things in the way** (the visitor's car parked on the grid or stopped on the road, the camera when it is lower than 4 m): steer round into a line with room and keep going; brake only when no line has room. A car stopped short with a clear line edges across onto it.
- **Contact with the visitor's car is accepted.** An AI car tries to pass without touching; if it touches anyway, it is the nudge of ADR 14. The AI cars do not touch one another.
- **At full lock above bend speed a car lifts**, and brakes when more than 1 m off its line, so it does not run wide onto the grass.
- **Names stay neutral:** `fastLine`, lanes, `attack`, `defend`, `back`. Nothing on screen changes: no positions, timing or names.

## Consequences

- The driver in `core/pace.ts` is larger: roles, the blend, the lane choice, the give-up and the cool-downs. It is pure code with its own tests and can be tuned without touching the car's model.
- The AI cars lap in about 21 s alone, faster than before on the fast line, and the pack keeps its pace while the visitor drives.
- Passes are few, by choice; two cars side by side in two lanes are seen far more often than a change of order.
- A visitor who sets off slowly, or stops on the road, can be passed close by or touched; the touch costs only the speed at which the two were closing.
- About 3 KB more script than ADR 15's cars; the frame-time figures with four racing cars are in `docs/performance.md`.
