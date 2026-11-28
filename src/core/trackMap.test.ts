import { describe, expect, it } from 'vitest';
import { PLACE_BOXES } from './layout.ts';
import { TRACK, nearestOnTrack, trackLength, trackOutline } from './track.ts';
import { MAP_VIEW, MAP_VIEW_BOX, lapMarkers, placeMarkers } from './trackMap.ts';

const inside = (x: number, z: number, margin: number) =>
  x >= MAP_VIEW.x + margin &&
  x <= MAP_VIEW.x + MAP_VIEW.width - margin &&
  z >= MAP_VIEW.y + margin &&
  z <= MAP_VIEW.y + MAP_VIEW.height - margin;

describe('the track map', () => {
  it('frames the whole circuit and every place with room to spare', () => {
    for (let i = 0; i < TRACK.count; i++) {
      expect(inside(TRACK.xz[i * 2]!, TRACK.xz[i * 2 + 1]!, 10)).toBe(true);
    }
    for (const box of PLACE_BOXES) expect(inside(box.x, box.z, 10)).toBe(true);
    expect(MAP_VIEW_BOX.split(' ').map(Number)).toHaveLength(4);
  });

  it('shares its coordinates with the outline path', () => {
    const first = trackOutline().match(/^M\s*(-?[\d.]+)[ ,](-?[\d.]+)/);
    expect(first).not.toBeNull();
    expect(Number(first![1])).toBeCloseTo(TRACK.xz[0]!, 0);
    expect(Number(first![2])).toBeCloseTo(TRACK.xz[1]!, 0);
  });

  it('puts seven lap markers on the centre line, evenly spaced in lap order', () => {
    const markers = lapMarkers(7);
    expect(markers).toHaveLength(7);
    markers.forEach((m, i) => {
      const near = nearestOnTrack(m.x, m.z, { index: 0, distance: 0, along: 0 });
      // `nearestOnTrack` answers to the nearest sample, and samples are about a metre apart.
      expect(near.distance).toBeLessThan(0.6);
      expect(Math.abs(near.along - ((i + 0.5) / 7) * trackLength)).toBeLessThan(1);
    });
  });

  it('marks the three places at their parking boxes', () => {
    const places = placeMarkers();
    expect(places.map((p) => p.space)).toEqual(['career', 'projects', 'contact']);
    for (const p of places) {
      expect(PLACE_BOXES.some((b) => b.place === p.space && b.x === p.x && b.z === p.z)).toBe(true);
    }
  });
});
