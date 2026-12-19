/**
 * Small differences between the AI cars, so that gaps open and passes happen on their own. Each
 * trait is a factor near 1, seeded by the car's place in the field, so every visit sees the same
 * cars. Pure numbers: no three, no DOM.
 */
import { seededRandom } from './sky.ts';

export interface Traits {
  /** Times the car's top speed on tarmac. */
  top: number;
  /** Times the share of a bend's radius its turning circle may take: above 1 corners faster. */
  corner: number;
  /** Times the braking it counts on to stop short of something: above 1 brakes later. */
  brake: number;
}

export const TRAITS = {
  /** Each factor is within this share of 1, either way. */
  spread: 0.04,
  /** Mixed with the car's index to seed its traits. */
  seed: 1999,
} as const;

/** No difference: what the visitor's car and a car without traits have. */
export const EVEN: Readonly<Traits> = { top: 1, corner: 1, brake: 1 };

/** The traits of the `i`th AI car: the same for every visit. */
export function traitsFor(i: number): Traits {
  const random = seededRandom(TRAITS.seed + 7919 * i);
  const factor = () => 1 + TRAITS.spread * (2 * random() - 1);
  return { top: factor(), corner: factor(), brake: factor() };
}
