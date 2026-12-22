import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { FrameStats } from '../core/frame-stats.ts';
import { zoneAt } from '../core/layout.ts';
import { formatRoute } from '../core/route.ts';
import { nearestOnTrack } from '../core/track.ts';
import { carPose } from '../state/carPose.ts';
import { KNOWN } from '../state/known.ts';
import { otherBodies, otherPoses } from '../state/otherCars.ts';

const REPORT_EVERY = 0.5;
const onTrack = { index: 0, distance: 0, along: 0 };

export interface PerfReport {
  /** Frames drawn since the probe started: it stops counting while the frame loop is paused. */
  frames: number;
  calls: number;
  triangles: number;
  /** Geometries and textures the renderer holds on the GPU (`info.memory`). */
  geometries: number;
  textures: number;
  /** Milliseconds between frames, capped by the display's refresh rate. */
  meanMs: number;
  p95Ms: number;
  /** The renderer's device pixel ratio (the quality governor may lower it). */
  dpr: number;
  /** Where the car is and how fast it goes, from `carPose`, for browser tests. */
  x: number;
  z: number;
  speed: number;
  /**
   * The place whose box the car is in, as its link (`#/career`), or empty when it is in none
   * (`zoneAt` in `core/layout.ts`).
   */
  zone: string;
  /** Meters along the lap of AI car 0's place, or -1 while it is not in the scene. */
  otherAlong: number;
}

/**
 * Reports draw calls, triangles, GPU memory counts, frame times and where the car is, twice a second, without React
 * state.
 * The report object is reused, so copy what you keep.
 */
export function PerfProbe({ onReport }: { onReport: (report: Readonly<PerfReport>) => void }) {
  // For the performance measurements, which drive a lap from inside the page: the live pose.
  useEffect(() => {
    const page = window as unknown as { circuitCar?: typeof carPose };
    page.circuitCar = carPose;
    return () => {
      delete page.circuitCar;
    };
  }, []);
  const stats = useRef(new FrameStats());
  const sinceReport = useRef(0);
  const report = useRef<PerfReport>({
    frames: 0,
    calls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    meanMs: 0,
    p95Ms: 0,
    dpr: 1,
    x: 0,
    z: 0,
    speed: 0,
    zone: '',
    otherAlong: -1,
  });

  const frames = useRef(0);

  useFrame(({ gl }, delta) => {
    frames.current += 1;
    stats.current.push(delta * 1000);
    sinceReport.current += delta;
    if (sinceReport.current < REPORT_EVERY) return;
    sinceReport.current = 0;
    const r = report.current;
    r.frames = frames.current;
    // Read before this frame renders, so these describe the previous frame.
    r.calls = gl.info.render.calls;
    r.triangles = gl.info.render.triangles;
    r.geometries = gl.info.memory.geometries;
    r.textures = gl.info.memory.textures;
    r.dpr = gl.getPixelRatio();
    r.meanMs = stats.current.mean();
    r.p95Ms = stats.current.percentile(0.95);
    r.x = carPose.x;
    r.z = carPose.z;
    r.speed = carPose.speed;
    const zone = zoneAt(carPose.x, carPose.z, KNOWN);
    r.zone = zone ? formatRoute(zone) : '';
    const first = otherPoses[0]!;
    r.otherAlong = otherBodies[0]!.on ? nearestOnTrack(first.x, first.z, onTrack).along : -1;
    onReport(r);
  });

  return null;
}
