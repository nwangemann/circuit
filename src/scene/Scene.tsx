import { Canvas, useThree } from '@react-three/fiber';
import { NoToneMapping, SRGBColorSpace } from 'three';
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { CHASE } from '../core/chase.ts';
import { PALETTE } from '../core/palette.ts';
import { sceneVisibility, setContextLost, subscribeVisibility } from '../state/visibility.ts';
import { PerfProbe, type PerfReport } from './PerfProbe.tsx';
import { QualityGovernor } from './QualityGovernor.tsx';

/**
 * Colour (docs/world.md, "Look"). Output is sRGB, with no tone mapping: a surface in plain light
 * shows the colour the palette gives it, and unlit things match the lit things beside them.
 * Every tone curve three.js offers was built for photographic scenes and darkens or shifts the
 * dark colours this night scene is made of.
 */
const RENDERER = { toneMapping: NoToneMapping, outputColorSpace: SRGBColorSpace } as const;

/** `?perf` shows draw calls and frame times over the scene. */
const SHOW_PERF = new URLSearchParams(window.location.search).has('perf');

/**
 * The camera before there is a car to follow: fixed, looking at the origin (React Three Fiber
 * aims a camera that is given no rotation at the origin).
 */
const CAMERA = { fov: CHASE.fovDeg, near: 0.1, far: 700, position: [0, 30, 60] } as const;

const GROUND_SIZE = 600;
/** A placeholder to look at until the circuit is drawn. */
const BOX_SIZE = 20;

/**
 * The 3D scene. For now it is a shell: grass and one box, seen from a fixed camera. It is a
 * picture of content that the DOM interface also holds, so it is one image to assistive
 * technology. Loaded as its own chunk (ADR 3).
 *
 * The frame loop stops while the page is hidden or the WebGL context is lost, so a background
 * tab costs nothing.
 */
export default function Scene() {
  const onPerf = usePerfOverlay();
  const { pageHidden, contextLost } = useSyncExternalStore(subscribeVisibility, sceneVisibility);
  return (
    <>
      <Canvas
        className="scene"
        dpr={[1, 2]}
        frameloop={pageHidden || contextLost ? 'never' : 'always'}
        camera={CAMERA}
        gl={RENDERER}
        role="img"
        aria-label="A 3D view of a small race circuit at blue hour. The sections, panels and links on this page hold everything it shows."
      >
        <color attach="background" args={[PALETTE.skyMid]} />
        <hemisphereLight args={[PALETTE.skyLight, PALETTE.grass, 1.6]} />
        <directionalLight color={PALETTE.signWarm} intensity={1.4} position={[30, 60, 40]} />
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[GROUND_SIZE, GROUND_SIZE]} />
          <meshLambertMaterial color={PALETTE.grass} />
        </mesh>
        <mesh position={[0, BOX_SIZE / 2, 0]}>
          <boxGeometry args={[BOX_SIZE, BOX_SIZE, BOX_SIZE]} />
          <meshLambertMaterial color={PALETTE.garageWall} flatShading />
        </mesh>
        <ContextWatch />
        <QualityGovernor />
        {SHOW_PERF && <PerfProbe onReport={onPerf.report} />}
      </Canvas>
      {SHOW_PERF && <output ref={onPerf.output} className="perf" aria-live="off" />}
    </>
  );
}

/**
 * The `?perf` overlay: draw calls, triangles, mean and p95 frame interval and the pixel ratio,
 * written straight into an `<output>` twice a second (no React state), and onto its `data-*`
 * attributes for scripts.
 */
function usePerfOverlay() {
  const output = useRef<HTMLOutputElement>(null);
  const report = useCallback((r: Readonly<PerfReport>) => {
    const el = output.current;
    if (!el) return;
    const mean = r.meanMs.toFixed(1);
    const p95 = r.p95Ms.toFixed(1);
    el.textContent = `${r.calls} draw calls · ${r.triangles} tris · ${mean} ms mean · ${p95} ms p95 · ${r.dpr}× px`;
    el.dataset.frames = String(r.frames);
    el.dataset.calls = String(r.calls);
    el.dataset.mean = mean;
    el.dataset.p95 = p95;
    el.dataset.dpr = String(r.dpr);
  }, []);
  return { output, report };
}

/**
 * Follows the canvas's WebGL context: when the browser takes it away the plain resume stands in
 * (`setContextLost`), and when it gives it back the scene returns. `preventDefault` on loss is
 * what allows the context to be restored. Renders nothing.
 */
function ContextWatch() {
  const canvas = useThree((s) => s.gl.domElement);
  useEffect(() => {
    const lost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const restored = () => setContextLost(false);
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', restored);
    return () => {
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
    };
  }, [canvas]);
  return null;
}
