import { describe, expect, it } from 'vitest';
import { SIGN } from './layout.ts';
import {
  DESKTOP_VIEW,
  PHONE_VIEW,
  SIGHT_MINIMUM,
  earnsItsPlace,
  sightline,
  type Work,
} from './sightline.ts';
import { TRACK, trackLength } from './track.ts';

/** The name sign's whole slab (`dev/specs.md`, "The name sign"). */
const SIGN_WORK: Work = {
  x: SIGN.x,
  z: SIGN.z,
  baseY: SIGN.baseY,
  height: 14.4,
  width: 48.6,
  facing: 0,
};

/** Something across the main straight, 60 m past the start line. */
const across = {
  x: TRACK.xz[0]!,
  z: TRACK.xz[1]! - 60,
  baseY: 0,
  height: 14,
  width: 19,
  facing: 0,
};

describe('sightline', () => {
  it('finds the name sign long and large on a desktop and on a phone', () => {
    const desktop = sightline(SIGN_WORK, DESKTOP_VIEW);
    const phone = sightline(SIGN_WORK, PHONE_VIEW);
    expect(desktop.seconds).toBeGreaterThan(5);
    expect(desktop.tall).toBeGreaterThan(0.2);
    expect(phone.seconds).toBeGreaterThan(3.5);
    expect(phone.wide).toBeGreaterThan(0.9);
    expect(earnsItsPlace(desktop, SIGHT_MINIMUM.desktop)).toBe(true);
    expect(earnsItsPlace(phone, SIGHT_MINIMUM.phone)).toBe(true);
    // It is at its tallest on the main straight, before the first corner.
    expect(desktop.bestAt).toBeLessThan(trackLength * 0.2);
  });

  it('counts a wall across the track as standing in front of the road, and a portal as clear', () => {
    const wall = sightline(across, DESKTOP_VIEW);
    const portal = sightline({ ...across, opening: { width: 15, height: 10 } }, DESKTOP_VIEW);
    expect(wall.road).toBeGreaterThan(1);
    expect(portal.road).toBe(0);
    expect(portal.seconds).toBe(wall.seconds);
    expect(earnsItsPlace(wall, SIGHT_MINIMUM.desktop)).toBe(false);
    expect(earnsItsPlace(portal, SIGHT_MINIMUM.desktop)).toBe(true);
    expect(
      earnsItsPlace(
        sightline({ ...across, opening: { width: 15, height: 10 } }, PHONE_VIEW),
        SIGHT_MINIMUM.phone,
      ),
    ).toBe(true);
  });

  it('sees nothing of a work behind the camera all lap, or too far off to read', () => {
    const far = sightline({ x: 0, z: 2000, baseY: 0, height: 10, width: 10 }, DESKTOP_VIEW);
    expect(far.seconds).toBe(0);
    expect(far.tall).toBe(0);
  });
});
