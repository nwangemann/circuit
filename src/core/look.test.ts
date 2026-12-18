import { describe, expect, it } from 'vitest';
import {
  AIR,
  GRASS_LOOK,
  LOOK,
  ROAD,
  WET_LOOK,
  grassSheen,
  kerbGlow,
  mowStripe,
  shoulder,
  streakLevel,
  streaksPerLap,
  TUNNEL_LIGHT,
  tunnelGlow,
  vignetteAt,
  wetMirror,
} from './look.ts';
import { CAR } from './car.ts';
import { TIERS } from './quality.ts';
import { trackLength } from './track.ts';

describe('shoulder', () => {
  it('leaves colours up to the knee unchanged', () => {
    for (const x of [0, 0.1, 0.3, LOOK.knee]) expect(shoulder(x)).toBe(x);
  });
  it('rises all the way, without a step at the knee, and never reaches 1', () => {
    let last = shoulder(LOOK.knee);
    expect(shoulder(LOOK.knee + 1e-6) - last).toBeLessThan(2e-6);
    for (let x = LOOK.knee + 0.05; x < 12; x += 0.05) {
      const y = shoulder(x);
      expect(y).toBeGreaterThan(last);
      expect(y).toBeLessThan(1);
      last = y;
    }
  });
  it('keeps a boosted colour apart from white', () => {
    expect(shoulder(LOOK.boost)).toBeGreaterThan(0.95);
    expect(shoulder(0.05 * LOOK.boost)).toBeLessThan(0.2);
  });
});

describe('vignetteAt', () => {
  it('keeps the middle whole and darkens only toward the corners', () => {
    expect(vignetteAt(0)).toBe(1);
    expect(vignetteAt(LOOK.vignetteFrom)).toBe(1);
    expect(vignetteAt(0.71)).toBeLessThan(1);
    expect(vignetteAt(2)).toBeCloseTo(1 - LOOK.vignette);
  });
});

describe('wetMirror', () => {
  it('mirrors least from above and most along the ground, never more than all the light', () => {
    expect(wetMirror(1)).toBe(WET_LOOK.facing);
    expect(wetMirror(0)).toBeCloseTo(WET_LOOK.facing + WET_LOOK.grazing);
    expect(wetMirror(0)).toBeLessThanOrEqual(1);
    expect(wetMirror(0.2)).toBeGreaterThan(wetMirror(0.6));
    expect(wetMirror(-1)).toBe(wetMirror(0));
  });
  it('lies between the tarmac and the paint', () => {
    expect(WET_LOOK.y).toBeGreaterThan(0.02);
    expect(WET_LOOK.y).toBeLessThan(0.03);
  });
  it("keeps the mirror's size as the high tier's", () => {
    expect(WET_LOOK.scale).toBe(TIERS.high.mirrorScale);
  });
});

describe('the grass', () => {
  it('is mown in stripes of one width, each the other way from its neighbours', () => {
    const { width, bearing } = GRASS_LOOK.mow;
    const ax = Math.cos(bearing);
    const az = Math.sin(bearing);
    for (const k of [-6, -1, 0, 3, 20]) {
      const at = (k + 0.5) * width;
      expect(mowStripe(ax * at, az * at)).toBe(-mowStripe(ax * (at + width), az * (at + width)));
      // Along a stripe nothing changes.
      expect(mowStripe(ax * at - az * 40, az * at + ax * 40)).toBe(mowStripe(ax * at, az * at));
    }
  });
  it('shines only at a low angle, and never as bright as a lamp', () => {
    expect(grassSheen(1)).toBe(0);
    expect(grassSheen(0)).toBeCloseTo(GRASS_LOOK.sheen.grazing);
    expect(grassSheen(0.1)).toBeGreaterThan(grassSheen(0.5));
    expect(grassSheen(-1)).toBe(grassSheen(0));
    expect(GRASS_LOOK.sheen.grazing + GRASS_LOOK.glint.strength).toBeLessThan(LOOK.threshold);
  });
  it('keeps its patterns between the two greens, and the verge under the paved ground', () => {
    const { mow, mottle, verge } = GRASS_LOOK;
    expect(mow.depth + mottle.depth / 2 + mottle.fineDepth / 2).toBeLessThanOrEqual(1);
    expect(verge.y).toBeGreaterThan(0);
    expect(verge.y).toBeLessThan(0.015);
    expect(verge.shade).toBeLessThan(1);
  });
});

describe('AIR', () => {
  it("keeps the cones off the ground and the mist under the car's wing", () => {
    // A mast is 14 m high: the cone's foot stays above the tarmac.
    expect(AIR.cone.length / Math.hypot(1, AIR.cone.lean)).toBeLessThan(14.4);
    for (const y of AIR.mist.heights) expect(y).toBeLessThan(1.25);
  });
  it('adds only a little light', () => {
    expect(AIR.cone.strength * LOOK.boost).toBeLessThan(LOOK.threshold);
    expect(AIR.mist.strength).toBeLessThan(0.15);
  });
});

describe('the light along the edge lines', () => {
  it('fits a whole number of streaks round the lap, near the spacing asked for', () => {
    const n = streaksPerLap(trackLength);
    expect(Number.isInteger(n)).toBe(true);
    expect(Math.abs(trackLength / n - ROAD.light.spacing)).toBeLessThan(ROAD.light.spacing / 4);
    expect(streaksPerLap(1)).toBe(1);
  });

  it('is brightest at the head and fades behind it, so a still shows the way', () => {
    expect(streakLevel(0)).toBe(1);
    expect(streakLevel(1)).toBeCloseTo(0, 10);
    let last = 1;
    for (let b = 0.05; b <= 1; b += 0.05) {
      const level = streakLevel(b);
      expect(level).toBeLessThan(last);
      last = level;
    }
    // Most of the gap between two heads is dark: the streaks read as separate.
    expect(streakLevel(0.6)).toBeLessThan(0.15);
  });

  it('runs ahead of the car at full speed, slowly enough not to flicker, and stays faint', () => {
    expect(ROAD.light.speed).toBeGreaterThan(CAR.maxSpeed);
    // A point on the line sees a head pass fewer than three times a second.
    expect(ROAD.light.speed / ROAD.light.spacing).toBeLessThan(3);
    expect(ROAD.light.strength).toBeLessThanOrEqual(1);
  });
});

describe('the kerbs answering the car', () => {
  const { near, reach, fade, fullSpeed } = ROAD.kerbs;

  it('lights a block in full beside a moving car, and not at all beyond its reach', () => {
    expect(kerbGlow(0, near, fullSpeed, 1 / 60)).toBe(1);
    expect(kerbGlow(0, 0, 2 * fullSpeed, 1 / 60)).toBe(1);
    expect(kerbGlow(0, reach, fullSpeed, 1 / 60)).toBe(0);
    expect(kerbGlow(0, 50, fullSpeed, 1 / 60)).toBe(0);
    const part = kerbGlow(0, (near + reach) / 2, fullSpeed, 1 / 60);
    expect(part).toBeGreaterThan(0);
    expect(part).toBeLessThan(1);
  });

  it('leaves the kerbs alone beside a parked car, and lights them in reverse', () => {
    expect(kerbGlow(0, 0, 0, 1 / 60)).toBe(0);
    expect(kerbGlow(0, 0, -fullSpeed, 1 / 60)).toBe(1);
    expect(kerbGlow(0, 0, fullSpeed / 2, 1 / 60)).toBeCloseTo(0.5, 10);
  });

  it('fades once the car has gone, to nothing, whatever the frame rate', () => {
    expect(kerbGlow(1, 50, fullSpeed, fade)).toBeCloseTo(Math.exp(-1), 10);
    let slow = 1;
    for (let i = 0; i < 30; i++) slow = kerbGlow(slow, 50, 0, 1 / 30);
    let fast = 1;
    for (let i = 0; i < 120; i++) fast = kerbGlow(fast, 50, 0, 1 / 120);
    expect(slow).toBeCloseTo(fast, 6);
    let level = 1;
    for (let i = 0; i < 600; i++) level = kerbGlow(level, 50, 0, 1 / 60);
    expect(level).toBe(0);
  });

  it('never dims a block the car is still beside', () => {
    expect(kerbGlow(1, near, fullSpeed, 10)).toBe(1);
  });
});

describe('the tunnel answering the car', () => {
  const { idle, near, fade } = TUNNEL_LIGHT;

  it('is full within reach of the car, either side of it', () => {
    expect(tunnelGlow(idle, 0, 1 / 60)).toBe(1);
    expect(tunnelGlow(idle, near, 1 / 60)).toBe(1);
    expect(tunnelGlow(idle, -near, 1 / 60)).toBe(1);
  });

  it('falls from full to idle in the fade time, whatever the frame rate, and never below idle', () => {
    let slow = 1;
    for (let i = 0; i < 30; i++) slow = tunnelGlow(slow, 50, fade / 30);
    let fast = 1;
    for (let i = 0; i < 120; i++) fast = tunnelGlow(fast, 50, fade / 120);
    expect(slow).toBeCloseTo(idle, 6);
    expect(fast).toBeCloseTo(idle, 6);
    expect(tunnelGlow(1, 50, fade / 2)).toBeCloseTo((1 + idle) / 2, 10);
    expect(tunnelGlow(idle, 50, 10)).toBe(idle);
  });
});
