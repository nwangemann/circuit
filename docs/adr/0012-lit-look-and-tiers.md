# 12. The lit look and the landing are the site, drawn in three tiers

- Status: accepted
- Date: 2026-12-18

## Context

ADR 3 kept the picture cheap: unlit emissive colors and additive halos for glow, no bloom pass, no tone mapping, one render of the scene a frame. That suits a weak phone, but at night the circuit's lamps, the name sign and the wet road are the picture, and without light that spreads and a road that mirrors it the scene looked flat.

A richer look was built beside the plain one and measured: bloom, a tone curve and a vignette in one output pass, a wet road that mirrors the scene, light in the air, patterned grass, and a landing that opens the site with a short show and a title card. On a recent laptop it stays well inside the frame budget. On a software renderer, or a device with little to spare, it does not, and the same picture cannot be asked of both.

## Options

- **Keep the plain look for everyone.** Cheapest, and the weakest picture on the machines most visitors use.
- **The lit look for everyone.** One picture to maintain, but a software renderer draws it at a few frames a second.
- **The lit look as an option the visitor turns on.** Nobody finds it, and the first view is the one that matters.
- **Tiers, chosen for the visitor.** The site picks what to draw from what the device reports, once, and the visitor never sees a setting.

## Decision

- The lit look and the landing are the site. The bare address opens the landing; there is no plain variant behind a switch.
- What is drawn comes in three tiers (`TIERS` in `src/core/quality.ts`), chosen once when the page loads (`pickTier`, read by `src/state/tier.ts`):
  - **low** when the browser reports a software renderer, or none;
  - **medium** on a touch device, or with at most 4 GB of memory, or at most 4 processor cores;
  - **high** otherwise.
- `?tier=high`, `?tier=medium` or `?tier=low` in the address chooses by hand.
- What each tier draws:

  |                                                        | High                  | Medium       | Low        |
  | ------------------------------------------------------ | --------------------- | ------------ | ---------- |
  | Bloom, tone curve, vignette, light in the air          | yes                   | yes          | no         |
  | The wet road's mirror, as a share of the screen's size | 0.5                   | 0.35         | none       |
  | Motes and ground mist                                  | yes                   | no           | no         |
  | Grass                                                  | mown stripes with dew | mown stripes | flat color |
  | Highest pixel ratio                                    | 2                     | 1.5          | 1.5        |

- Everything else is the same on every tier: the track and its works, the paint, the sky, the car, the landing and its show, and every control and panel.
- Within a tier the pixel ratio still adapts to the frame rate (`src/core/quality.ts`), from the tier's highest ratio down.
- The lit tiers draw through a half-float render target. The bloom is three.js's own pass from `three/examples/jsm`, which ships inside the `three` package, so no dependency is added. One output pass of our own then applies the tone curve and the vignette. The renderer's own tone mapping stays off.
- The wet road is a second render of the scene, mirrored in the ground, at the tier's size.
- The code for the lit look is a chunk of its own, loaded only on the lit tiers.
- The browser tests test the low tier in CI, where they draw on a software renderer, and the high tier (medium for a phone) on a Mac's GPU. The performance run measures each tier by name on a real GPU.

## Consequences

- Amends ADR 3: a bloom pass, a tone curve and a second render for reflections are now used on the lit tiers. Its other rules stand: three.js and React Three Fiber only, no post-processing library, no model, texture or font downloads at start-up, no shadow maps.
- Draw calls are budgeted by tier, since the lit tiers draw the scene twice: 280 on high and medium, 150 on low (`docs/standards.md`). Frame work has one budget for all three.
- A new effect states what it does on each tier, as a field of `TIERS`, and must leave the low tier complete: nothing a visitor needs may exist only on a lit tier.
- A device that reports little about itself can be put a tier too high or too low. The adaptive pixel ratio covers a tier that is too high; `?tier=` covers both.
- The bloom pass picks bright pixels by a line of three's shader that this project replaces, so a three.js upgrade must check that colored lamps still glow.
