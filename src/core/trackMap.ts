import { PLACE_BOXES } from './layout.ts';
import type { Space } from './route.ts';
import { TRACK, poseAt, trackLength } from './track.ts';

/**
 * The map of the circuit, as numbers: what the lap chart in the career panels and the mini-map
 * while driving draw. Map coordinates are the world's x and z, so −Z is at the top, as in
 * docs/world.md, and `trackOutline()` (an SVG path in the same coordinates) drops straight in.
 */

/** Room round the circuit inside the map's frame, metres. */
const MARGIN = 14;

function extent() {
  const { count, xz } = TRACK;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  const take = (x: number, z: number) => {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  };
  for (let i = 0; i < count; i++) take(xz[i * 2]!, xz[i * 2 + 1]!);
  // The places are part of the map too: the garage stands outside the loop.
  for (const box of PLACE_BOXES) take(box.x, box.z);
  return { minX, maxX, minZ, maxZ };
}

const E = extent();

/** The map's frame, for an SVG `viewBox`: the circuit and every place, with a margin. */
export const MAP_VIEW = {
  x: E.minX - MARGIN,
  y: E.minZ - MARGIN,
  width: E.maxX - E.minX + 2 * MARGIN,
  height: E.maxZ - E.minZ + 2 * MARGIN,
} as const;

export const MAP_VIEW_BOX = `${MAP_VIEW.x.toFixed(1)} ${MAP_VIEW.y.toFixed(1)} ${MAP_VIEW.width.toFixed(1)} ${MAP_VIEW.height.toFixed(1)}`;

export interface MapPoint {
  x: number;
  z: number;
}

/**
 * Where the lap markers are: `count` points spaced evenly round the lap, the first half a
 * spacing after the start line. The lap boards stand beside the same points.
 */
export function lapMarkers(count: number): MapPoint[] {
  const pose = { x: 0, z: 0, heading: 0 };
  return Array.from({ length: count }, (_, i) => {
    poseAt(((i + 0.5) / count) * trackLength, pose);
    return { x: pose.x, z: pose.z };
  });
}

const placeAt = (place: 'career' | 'projects' | 'contact') => {
  const box = PLACE_BOXES.find((b) => b.place === place)!;
  return { space: place, x: box.x, z: box.z };
};

/** The three places a visitor can open, where their parking boxes are. */
export function placeMarkers(): (MapPoint & { space: Exclude<Space, 'drive'> })[] {
  return [placeAt('career'), placeAt('projects'), placeAt('contact')];
}
