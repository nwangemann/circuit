import { describe, expect, it } from 'vitest';
import { TRACK, nearestOnTrack, trackLength, trackOutline } from './track.ts';
import { lapMarkers } from './trackMap.ts';

describe('the track map', () => {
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
});
