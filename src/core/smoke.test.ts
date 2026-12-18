import { describe, expect, it } from 'vitest';
import { createContact, type Contact } from './car.ts';
import {
  DUST,
  DUST_BEHIND,
  SMOKE,
  createSmoke,
  dustSource,
  liveSmoke,
  stepSmoke,
} from './smoke.ts';

const CAR = { heading: 0.4, speed: 20 };
const DT = 1 / 60;

function hit(impact: number): Contact {
  return { ...createContact(), touching: true, x: 10, z: -5, impact, scrape: 0 };
}

function scrape(speed: number): Contact {
  return { ...createContact(), touching: true, x: 10, z: -5, impact: 0, scrape: speed };
}

describe('stepSmoke', () => {
  it('ignores a hit of 2 m/s or less and a scrape of 3 m/s or less', () => {
    const s = createSmoke();
    stepSmoke(s, hit(2), CAR, DT);
    for (let f = 0; f < 60; f++) stepSmoke(s, scrape(3), CAR, DT);
    expect(liveSmoke(s)).toBe(0);
  });

  it('starts nothing while clear', () => {
    const s = createSmoke();
    for (let f = 0; f < 120; f++) stepSmoke(s, createContact(), CAR, DT);
    expect(liveSmoke(s)).toBe(0);
    expect(s.fade.every((v) => v === 0)).toBe(true);
  });

  it('starts a particle near the contact point, rising, and retires it after its life', () => {
    const s = createSmoke();
    stepSmoke(s, hit(5), CAR, DT);
    for (let i = 0; i < 5; i++) {
      expect(Math.abs(s.positions[i * 3]! - 10)).toBeLessThanOrEqual(SMOKE.jitter);
      expect(s.positions[i * 3 + 1]).toBeCloseTo(SMOKE.height, 6);
      expect(Math.abs(s.positions[i * 3 + 2]! + 5)).toBeLessThanOrEqual(SMOKE.jitter);
      expect(s.velocities[i * 3 + 1]).toBeGreaterThanOrEqual(SMOKE.minRise);
      expect(s.velocities[i * 3 + 1]).toBeLessThanOrEqual(SMOKE.maxRise);
      expect(s.lives[i]).toBeGreaterThanOrEqual(SMOKE.minLife);
      expect(s.lives[i]).toBeLessThanOrEqual(SMOKE.maxLife);
      expect(s.fade[i]).toBeCloseTo(SMOKE.opacity, 6);
    }
    stepSmoke(s, createContact(), CAR, 0.3);
    expect(s.sizes[0]).toBeGreaterThan(SMOKE.startSize);
    expect(s.fade[0]).toBeLessThan(SMOKE.opacity);
    expect(s.positions[1]).toBeGreaterThan(SMOKE.height);
    stepSmoke(s, createContact(), CAR, SMOKE.maxLife);
    expect(liveSmoke(s)).toBe(0);
  });

  it('shows one still puff for a hit under reduced motion, and nothing for a scrape', () => {
    const s = createSmoke();
    for (let f = 0; f < 60; f++) stepSmoke(s, scrape(15), CAR, DT, true);
    expect(liveSmoke(s)).toBe(0);
    stepSmoke(s, hit(20), CAR, DT, true);
    expect(liveSmoke(s)).toBe(1);
    const x = s.positions[0];
    stepSmoke(s, createContact(), CAR, 0.2, true);
    expect(s.positions[0]).toBe(x);
    expect(s.sizes[0]).toBeCloseTo(SMOKE.puffSize, 6);
    expect(s.fade[0]).toBeCloseTo(SMOKE.opacity / 2, 5);
    stepSmoke(s, createContact(), CAR, 0.21, true);
    expect(liveSmoke(s)).toBe(0);
  });
});

describe('dust', () => {
  const car = { x: 10, z: 20, heading: Math.PI / 2, speed: 12 };

  it('starts at the rear axle while the car is on grass, and nowhere off it', () => {
    const source = createContact();
    expect(dustSource(source, car, true)).toBe(source);
    expect(source.touching).toBe(true);
    // Heading π/2 faces +X: the rear axle is behind, toward −X.
    expect(source.x).toBeCloseTo(car.x - DUST_BEHIND);
    expect(source.z).toBeCloseTo(car.z);
    expect(source.scrape).toBe(12);
    expect(source.impact).toBe(0);
    dustSource(source, car, false);
    expect(source.touching).toBe(false);
    expect(source.scrape).toBe(0);
  });

  it('shows nothing under reduced motion', () => {
    const dust = createSmoke(DUST, 3);
    const source = createContact();
    for (let i = 0; i < 30; i++) {
      stepSmoke(dust, dustSource(source, car, true), car, DT, true, DUST);
    }
    expect(liveSmoke(dust)).toBe(0);
  });
});
