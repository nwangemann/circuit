import { describe, expect, it } from 'vitest';
import { airTime } from './jump.ts';
import { HERO, createHero, heroOpen, stepHero } from './hero.ts';

/** Runs `frames` frames of 1/60 s with the car in the air or not; returns every scale. */
function run(hero: ReturnType<typeof createHero>, airborne: boolean, frames: number): number[] {
  return Array.from({ length: frames }, () => stepHero(hero, airborne, 1 / 60));
}

describe('hero', () => {
  it('runs at full speed before the first jump and slows for the whole flight', () => {
    const hero = createHero();
    expect(run(hero, false, 30).every((s) => s === 1)).toBe(true);
    const flight = run(hero, true, 120);
    expect(flight.slice(10).every((s) => s === HERO.scale)).toBe(true);
    expect(heroOpen(hero)).toBe(true);
  });

  it('a fast flight fits in the slowed window', () => {
    expect(airTime(32) / HERO.scale).toBeLessThan(HERO.seconds);
  });

  it('holds the camera after the landing while the world eases back, then closes', () => {
    const hero = createHero();
    run(hero, true, 60);
    const hold = run(hero, false, Math.round(HERO.hold * 60) - 2);
    expect(heroOpen(hero)).toBe(true);
    for (let i = 1; i < hold.length; i++) expect(hold[i]!).toBeGreaterThanOrEqual(hold[i - 1]!);
    expect(hold[hold.length - 1]!).toBeGreaterThan(0.95);
    run(hero, false, 5);
    expect(heroOpen(hero)).toBe(false);
    expect(run(hero, false, 10).every((s) => s === 1)).toBe(true);
  });

  it('gives 1 throughout a second jump', () => {
    const hero = createHero();
    run(hero, true, 60);
    run(hero, false, 90);
    expect(run(hero, true, 60).every((s) => s === 1)).toBe(true);
  });
});
