# 21. A lens written by hand in the lit look's last pass

- Status: accepted
- Date: 2026-12-19
- Extends [ADR 12](0012-lit-look-and-tiers.md). No post-processing library is added (ADR 3).

## Context

High views (Projects, the crane shot of the guided lap) look like a model on a table when their top and bottom blur; speed and bright lamps read better with streaks and flares. These are the usual jobs of a post-processing library, which the project does not use.

## Options

- **A post-processing library.** Brings a dependency and its own render loop.
- **Nothing.** The lit look already has bloom and a tone curve.
- **Three small effects in the passes the lit look already has.**

## Decision

`core/lens.ts` holds every number (`LENS`) and `state/lens.ts` the values this frame; `Look.tsx` draws them.

- **Tilt-shift** (`tilt`): in the grade pass, a blur whose strength grows with the distance from a sharp horizontal band. It eases in on the Projects overview, Contact, the first 3 s of the landing's opening show and the crane shot (which sets `lens.force` while it has the view), and out elsewhere. 13 taps on high, 7 on medium.
- **Boost streaks** (`streak`): in the grade pass, an eight-tap radial blur from the car's place on the screen, with a clear zone round it, scaled by `carPose.boost`. Off in reduced motion.
- **Lamp flares** (`flare`, high tier only): a quarter-size target that stretches the bloom's bright pixels sideways in 16 taps, added to the grade before the vignette and the tone curve.

Medium has the tilt and the streaks and no flares; the lit look is not drawn on the low tier, so it has none. `?lens=tilt`, `?lens=streak` and `?lens=noflare` hold or remove an effect for shots.

## Consequences

- The grade pass is a little heavier and one more target is drawn on high; the measured cost is in [performance](../performance.md).
- The flare reads the bloom's bright target, so it depends on three's bloom pass keeping that target intact after its blur passes. A three upgrade must be checked for it, as for the bloom's own shader swap.
