import { describe, expect, it } from 'vitest';
import { HERO, createHero, stepHero } from './hero.ts';

/** Runs `frames` frames of 1/60 s with the car in the air or not; returns every scale. */
function run(hero: ReturnType<typeof createHero>, airborne: boolean, frames: number): number[] {
  return Array.from({ length: frames }, () => stepHero(hero, airborne, 1 / 60));
}

describe('hero', () => {
  it('runs at full speed before the first jump, slows during it and returns to 1 after', () => {
    const hero = createHero();
    expect(run(hero, false, 30).every((s) => s === 1)).toBe(true);
    const flight = run(hero, true, 60);
    expect(Math.min(...flight)).toBe(HERO.scale);
    expect(run(hero, false, 10).every((s) => s === 1)).toBe(true);
  });

  it('gives 1 throughout a second jump', () => {
    const hero = createHero();
    run(hero, true, 60);
    run(hero, false, 10);
    expect(run(hero, true, 60).every((s) => s === 1)).toBe(true);
  });
});
