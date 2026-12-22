# 20. The sky follows the career, and first light

- Status: accepted
- Date: 2026-12-19

## Context

The circuit is always at blue hour, and the career is seven laps (ADR 10). A single sky gave the garage's seven roles no sense of time passing, and gave a visitor who had seen everything nothing to mark it.

## Options

- **One sky.** Cheapest, and what the first version did.
- **Time of day from the clock.** Meaningless for a resume, and different for every visitor.
- **A sky for each role, and a short dawn at the end.** The sky says where in the career the visitor is, and the end has a reward.

## Decision

Seven skies in `src/core/palette.ts` (night 1 to 7: gold, coral, pink, magenta, violet, teal-blue, then the original blue hour) and a dawn palette. `core/nights.ts` holds `nightFor`, which maps a career stop's lap to a night, `NIGHT_EASE` and the dawn's clock. `src/state/night.ts` steps the current night's colors toward the target once a frame; `Sky.tsx` and `Lights.tsx` read them for the sky, the fog, the background, the hemisphere light and the stars. Outside Career the sky stays at night 7, which is the sky the landing's frames were made with.

First light: every visit begins with it. As the scene starts, the dawn mixes in over its clock (it once waited until every role had been opened and a lap driven; one default for everyone replaced that), a single shell of the opening volley bursts over the name, and the sky eases back to night 7 after about a minute (8 s up, 40 s held, 10 s down). It is meant to be unmistakable from any view, the chase camera included, which shows little sky: the dawn palette is pale, the stars fall to 0.1, the sky's light on the scene rises to 1.6 times (`DAWN_LIFT`), and the whole lit frame takes the dawn's warm tint. Under reduced motion there is no first light: the sky opens as the night of the place, because a fade of the whole picture over eight seconds is motion too (it once kept the dawn and dropped only the shell).

## Consequences

- The skies are colors only: no new draw calls, textures or geometry. The stars fade with each night's value.
- Nights 3 to 5 are close in hue; night 4 was moved to keep the seven apart.
- Each night also has a tint (`night<n>Tint`, `skyTint` white for night 7). The lit look's last pass multiplies the whole picture by it, evened to a luminance of 1, so the lamps, the wet road, the garage and the name all take the night's color at the same brightness; the Career view shows little sky, and a sky alone barely changed it. On the flat tier the floodlight takes the tint instead.
- A change to night 7 changes the landing's frames, so the sky's north (`NORTH_CLEAR_DEG`) stays clear of anything but the afterglow.
