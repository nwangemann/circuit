/**
 * Where everything stands, and where the camera stands to look at it. One unit is one metre and
 * +Y is up. Pure numbers; the scene reads them, and docs/world.md has the map.
 */
export type Vec3 = readonly [x: number, y: number, z: number];

/** A resting view of the camera: where it stands and what it looks at. */
export interface Station {
  position: Vec3;
  target: Vec3;
  /** What the station is about: the middle of the thing being shown. */
  focus: Vec3;
}
