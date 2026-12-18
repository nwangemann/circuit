# 4. Navigation: driving, plus places that follow the address

- Status: accepted
- Date: 2026-11-27

## Context

A visitor may have a minute. They must reach any section at once, always know how to get back, and never get lost or stuck. Driving a car round a circuit is the point of this world, but it must not be the only way to read the resume: free movement is slow, hard on touch screens, and useless to a keyboard-only or screen-reader user.

## Options

- **Driving only.** Engaging, but a section is as far away as the visitor's driving is good.
- **A guided camera only**, as in trail. Every place is one action away, but there is no reason for the car.
- **Both, with the address deciding which.** Drive freely on one route; every other route is a place with a fixed view and a panel.

## Decision

- The address says which place is open. `#/drive` is driving; `#/career`, `#/career/<stop>`, `#/projects`, `#/projects/<repository>` and `#/contact` are places (`core/route.ts`). The links are the same as trail's, apart from Drive. A bare or unknown address is the default view, Career open at the current role, and is left as it is, with no extra history entry (amended 2026-11-28: it was driving, from the garage).
- Every control changes `location.hash`; the car, the camera, the panels and the status line follow it. Hash links, so the site works on static hosting with no server rules.
- **The landing** (amended 2026-12-17). A fifth route, the landing, has the bare address `#/` as its link: the car waits on the starting grid, at rest, and the camera rests low behind it, looking up the main straight to the name (`landingStation` in `core/layout.ts`). It is the default view only where it is switched on, by a flag that `parseRoute`, `defaultRoute` and `parentRoute` take; where it is off, a bare address is Career at the current role as before, and no link leads to the landing. With it on, the landing is the top level: Escape goes from a place to Drive and from Drive to the landing, and stays there. Holding the throttle or brake for a quarter of a second on the landing starts driving, from the grid. The reset key still returns the car to the garage. The dock keeps its four spaces; the landing is not one of them.
- **Driving.** Only the simulation moves the car, and only the chase camera moves the view. The car's position is not in the address: a reload starts with the car parked in the garage.
- **Opening a place by driving.** Each place has a painted box. While the car is in it, a button names the place; pressing it, or stopping in the box for half a second, opens it. A box that has just been left does not open again until the car has gone out and come back.
- **Opening a place without driving.** The dock, the number keys, a click on the building and any link open it directly. The car is put in that place's box: it glides if it is near and is placed there if it is far. There is no autopilot.
- **Visiting.** The car takes no steering. The camera rests at a station defined for the route (`stationFor` in `core/layout.ts`), which frames its subject in the part of the window the panel leaves free.
- **Leaving.** Close, Escape (up one level, ending at Drive), Drive, or holding the throttle or brake for a quarter of a second. Escape in Drive goes back to the last place that was open, or to the default view (amended 2026-11-28).
- **History.** A move made with a control (the dock, a key, a link, a click, the place button) adds a history entry. A move the car makes itself (stopping in a box to open it, driving away from a place) replaces the current entry, so a few minutes of driving do not leave dozens of entries behind Back (amended 2026-11-28).
- `Enter` and `Space` open the place whose box the car is in only while focus is on the page or the canvas, never over a focused link or button.
- A dock with the four spaces is always on screen.
- With `prefers-reduced-motion`, the view cuts between places instead of travelling, and the chase camera follows without lag.

## Consequences

- Every place can be shared, bookmarked and reached with the browser's Back button.
- Keyboard, pointer, touch and screen-reader users all use the same routes, so they cannot diverge, and nobody has to drive to read anything.
- There are two modes to keep apart: the movement keys drive in Drive and step between items elsewhere. The controls table in `docs/world.md` is the reference.
- Steering is car-relative (left and right steer the car), which suits a chase camera and a thumb stick.

Amended 2026-12-18: ADR 12 made the landing the default. The bare address opens it on every visit, with no flag, and the fallbacks above for where it is off no longer apply.
