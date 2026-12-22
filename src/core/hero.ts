/**
 * The hero moment: the first time in a visit the visitor's car leaves a ramp, the world runs
 * slowly for the whole flight, and for a moment after the landing while it eases back to full
 * speed; the view is taken by a low camera beside the ramp all that time (which the scene does).
 * Pure numbers: `stepHero` returns the factor to multiply the frame's time by.
 */
export const HERO = { scale: 0.4, seconds: 2.5, ease: 0.1, hold: 0.9 } as const;

export interface Hero {
  /** Whether the moment has already happened this visit. */
  used: boolean;
  /** Seconds into the window, or −1 when it is not open. */
  t: number;
  /** Seconds since the landing (or since the flight's cap), or −1 while still in the air. */
  after: number;
}

export function createHero(): Hero {
  return { used: false, t: -1, after: -1 };
}

/** Whether the window is open: the ramp camera has the view. */
export function heroOpen(hero: Readonly<Hero>): boolean {
  return hero.t >= 0;
}

const smooth = (x: number): number => x * x * (3 - 2 * x);

/**
 * Advances the window by `realDt` seconds and returns the time scale: 1 outside it, easing down
 * to `HERO.scale` over `HERO.ease` seconds as the car leaves the lip, held there in the air (at
 * most `HERO.seconds` of real time), then easing back to 1 over `HERO.hold` seconds after the
 * landing, when the window closes. It opens on the first frame `airborne` is true while unused.
 */
export function stepHero(hero: Hero, airborne: boolean, realDt: number): number {
  if (hero.t < 0) {
    if (hero.used || !airborne) return 1;
    hero.used = true;
    hero.t = 0;
    hero.after = -1;
  } else {
    hero.t += realDt;
    if (hero.after >= 0) hero.after += realDt;
    else if (!airborne || hero.t >= HERO.seconds) hero.after = 0;
    if (hero.after >= HERO.hold) {
      hero.t = -1;
      hero.after = -1;
      return 1;
    }
  }
  const inn = Math.min(hero.t / HERO.ease, 1);
  const out = hero.after < 0 ? 0 : smooth(hero.after / HERO.hold);
  const slow = (1 - HERO.scale) * inn * (1 - out);
  return 1 - slow;
}
