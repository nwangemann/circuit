/**
 * The hero moment: the first time in a visit the visitor's car leaves a ramp, the world runs at
 * half speed for half a second (and the view is taken by a low camera beside the ramp, which the
 * scene does). Pure numbers: `stepHero` returns the factor to multiply the frame's time by.
 */
export const HERO = { scale: 0.5, seconds: 0.5, ease: 0.08 } as const;

export interface Hero {
  /** Whether the moment has already happened this visit. */
  used: boolean;
  /** Seconds into the window, or −1 when it is not open. */
  t: number;
}

export function createHero(): Hero {
  return { used: false, t: -1 };
}

/** Whether the window is open. */
export function heroOpen(hero: Readonly<Hero>): boolean {
  return hero.t >= 0;
}

/**
 * Advances the window by `realDt` seconds and returns the time scale: 1 outside it, `HERO.scale`
 * inside, eased over `HERO.ease` seconds at each end. It opens on the first frame `airborne` is
 * true while unused, and closes at `HERO.seconds` or when the car lands.
 */
export function stepHero(hero: Hero, airborne: boolean, realDt: number): number {
  if (hero.t < 0) {
    if (hero.used || !airborne) return 1;
    hero.used = true;
    hero.t = 0;
  } else {
    hero.t += realDt;
    if (hero.t >= HERO.seconds || !airborne) {
      hero.t = -1;
      return 1;
    }
  }
  const edge = Math.min(hero.t, HERO.seconds - hero.t) / HERO.ease;
  const k = Math.min(Math.max(edge, 0), 1);
  return 1 - (1 - HERO.scale) * k;
}
