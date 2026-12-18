# 11. Places open by stopping anywhere in their area

- Status: accepted
- Date: 2026-12-17

## Context

Each place (Career, Projects and its six bays, Contact) opened when the car stopped within 2.8 m of the middle of its painted box for half a second. Driving a small car into a 3 × 4.4 m box takes aim and a few corrections, most of all on a touch stick, so a visitor who had clearly arrived at a place often had to shuffle about before anything happened.

## Options

- **Bigger boxes.** Easier to hit, but the six bay boxes are under 6 m apart, so they cannot grow much, and it is still a box to aim for.
- **Areas, opened by standing still.** Each place owns a stretch of ground the visitor can already see. Standing still anywhere inside it is taken as the wish to open it.
- **Opening on arrival, without stopping.** Quickest, but anyone driving through the paddock would open a panel they did not want.

## Decision

- Each place has an area (`PLACE_AREAS` in `src/core/layout.ts`): the garage's floor for Career, the paddock pad for Projects, and the tower's forecourt (a 14 m circle, at least 5 m clear of the track) for Contact. Every area is well off the track, so stopping on the circuit opens nothing.
- On the paddock pad the middle (6 m round its centre) opens the projects overview; anywhere else opens the bay in focus, the project named on the focus card. A bay with no project opens the overview.
- The car counts as stopped below 0.5 m/s, and the place opens after 0.8 s stopped (`SESSION` in `src/core/session.ts`). A car slowing through an area, or creeping across it, opens nothing.
- When a visit ends, the area the car is in stays shut until the car has moved 6 m from where the visit ended, or left the area. So the visitor can drive away, or across the paddock to another bay, and stop again to open what is there.
- The valet then glides the car to the place's box, a little faster than before (spring 6/s, from 5/s), so the move in stays short even from the far side of an area.
- Each area's outline is painted on the ground: a rectangle on the garage's floor, a ring just inside the edge of the paddock pad and a ring round the tower's forecourt. The parking spots, where the car rests on a visit and where a link puts it, are not marked, so there is nothing small to aim for.

## Consequences

- The place button ("Open Career") shows anywhere in an armed area, not only in a box.
- The bay in focus is kept by the car's session (`session.sector`), and the `Driver` reads it from there, so the focus card and what stopping opens always agree.
- Amendment: the valet always turns the car to the box's heading, nose out, whether it drove in or was sent by a link, so every visit starts from the same pose and has one way out: hold the throttle. A ring painted on the garage floor marks where the car stands.
- Amends the parking rule described with ADR 4's navigation: parking in a box becomes stopping in an area. Links, keys, the dock, Escape and driving away work as before.
