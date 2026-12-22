import { Canvas, useThree } from '@react-three/fiber';
import { NoToneMapping, SRGBColorSpace, WebGLRenderTarget, type WebGLRenderer } from 'three';
import {
  createElement,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { CHASE } from '../core/chase.ts';
import { PALETTE } from '../core/palette.ts';
import { FOG } from '../core/sky.ts';
import { LIT } from '../state/look.ts';
import { reached } from '../state/stages.ts';
import { TIER } from '../state/tier.ts';
import { useChunk } from '../ui/useChunk.ts';
import type { Stick } from '../core/steering.ts';
import {
  sceneVisibility,
  setContextLost,
  setSceneReady,
  subscribeVisibility,
} from '../state/visibility.ts';
import { SkillWall } from './SkillWall.tsx';
import { CareerTower } from './CareerTower.tsx';
import { CarTrails } from './CarTrails.tsx';
import { BoostStrip } from './BoostStrip.tsx';
import { CameraDirector } from './CameraDirector.tsx';
import { Driver } from './Driver.tsx';
import { OtherCars } from './OtherCars.tsx';
import { SprayMount } from './Spray.tsx';
import { Garage } from './Garage.tsx';
import { Fins } from './Fins.tsx';
import { Tunnel } from './Tunnel.tsx';
import { Field } from './Field.tsx';
import { Gates } from './Gates.tsx';
import { Monogram } from './Monogram.tsx';
import { NameSign } from './NameSign.tsx';
import { FirstLight } from './Fireworks.tsx';
import { Overture } from './Overture.tsx';
import { Paddock } from './Paddock.tsx';
import { Trackside } from './Trackside.tsx';
import { Ground } from './Ground.tsx';
import { Joystick } from './Joystick.tsx';
import { Curbs } from './Curbs.tsx';
import { Lights } from './Lights.tsx';
import { PerfProbe, type PerfReport } from './PerfProbe.tsx';
import { QualityGovernor } from './QualityGovernor.tsx';
import { Ramp } from './Ramp.tsx';
import { Sky } from './Sky.tsx';
import { Tower } from './Tower.tsx';

/**
 * Color (docs/world.md, "Look"). Output is sRGB, with no tone mapping: a surface in plain light
 * shows the color the palette gives it, and unlit things match the lit things beside them.
 * Every tone curve three.js offers was built for photographic scenes and darkens or shifts the
 * dark colors this night scene is made of.
 */
reached('scene-chunk');

const RENDERER = { toneMapping: NoToneMapping, outputColorSpace: SRGBColorSpace } as const;

/** Tells the page the scene can be opened, two frames after it starts drawing. */
function announceFirstFrames() {
  requestAnimationFrame(() => requestAnimationFrame(setSceneReady));
}

/**
 * The longest the first frame waits for the shaders, in milliseconds. A browser without parallel
 * compiling has finished by the time it is asked; this is for one that never answers.
 */
const COMPILE_WAIT_MS = 4000;

import { CameraHold } from './CameraHold.tsx';

/** The lit look's post-processing: its own chunk, loaded only on a tier that draws it. */
const loadLook = () => import('./Look.tsx');
if (LIT) void loadLook();

/** `?perf` shows draw calls and frame times over the scene. */
const SHOW_PERF = new URLSearchParams(window.location.search).has('perf');

/**
 * The camera. The director places it from the first frame; this start is only where it is
 * before then.
 */
const CAMERA = { fov: CHASE.fovDeg, near: 0.1, far: 700, position: [0, 30, 60] } as const;

/**
 * The 3D scene: the circuit under the blue-hour sky, the name sign, the trackside and the car
 * that the visitor drives, seen by the camera director. The places are gray boxes until their
 * models are built. It is a picture of content that the DOM interface also holds, so it is one
 * image to assistive technology. Loaded as its own chunk (ADR 3).
 *
 * The frame loop stops while the page is hidden or the WebGL context is lost, so a background
 * tab costs nothing.
 */
export default function Scene({ stick }: { stick: Stick }) {
  const onPerf = usePerfOverlay();
  const visibility = useSyncExternalStore(subscribeVisibility, sceneVisibility);
  const { pageHidden, contextLost } = visibility;
  // Drawn and waiting to be opened (`openScene`): nothing moves until the visitor can see it.
  const held = visibility.ready && !visibility.drawn;
  // Nothing is drawn until the shaders have compiled (`CompileAhead`), so the first frame does
  // not stop the page while it waits for them.
  const [compiled, setCompiled] = useState(false);
  // On a lit tier the look draws every frame, so the first frame waits for it too: the scene is
  // never seen without it.
  const [looked, setLooked] = useState(!LIT);
  const ready = compiled && looked;
  useEffect(() => {
    if (ready) announceFirstFrames();
  }, [ready]);
  const onCompiled = useCallback(() => setCompiled(true), []);
  const onLook = useCallback(() => setLooked(true), []);
  return (
    <>
      <Canvas
        id="scene"
        data-tier={TIER}
        className="scene"
        dpr={[1, 2]}
        frameloop={pageHidden || contextLost || held || !ready ? 'never' : 'always'}
        camera={CAMERA}
        gl={RENDERER}
        onCreated={onCanvas}
        role="img"
        aria-label="A 3D view of a small race circuit at blue hour. The sections, panels and links on this page hold everything it shows."
      >
        <color attach="background" args={[PALETTE.skyMid]} />
        <fog attach="fog" args={[PALETTE[FOG.color], FOG.near, FOG.far]} />
        <Sky />
        <Lights />
        <Ground />
        <Curbs />
        <Parts stick={stick} onCompiled={onCompiled} />
        <CameraDirector />
        <ContextWatch />
        <QualityGovernor />
        <CameraHold />
        {LIT && <LookChunk onReady={onLook} />}
        {SHOW_PERF && <PerfProbe onReport={onPerf.report} />}
      </Canvas>
      <Joystick stick={stick} />
      {SHOW_PERF && <output ref={onPerf.output} className="perf" aria-live="off" />}
    </>
  );
}

/** How many steps the scene's parts mount in. */
const STEPS = 5;

/**
 * Everything in the scene but the sky, the lights and the ground, mounted after them in five
 * steps, each a task of its own, and all before the first frame: building the whole scene in
 * one go stopped the page for 0.4 s on a slow processor. The shaders are compiled in the last
 * step, when the scene is whole. The lit look is not one of the parts: it mounts when its chunk
 * arrives, and walks the scene again on its first frame (`Look.tsx`).
 */
function Parts({ stick, onCompiled }: { stick: Stick; onCompiled: () => void }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (step >= STEPS) return;
    const timer = setTimeout(() => setStep(step + 1), 0);
    return () => clearTimeout(timer);
  }, [step]);
  return (
    <>
      {step >= 1 && (
        <>
          <Garage />
          <Paddock />
          <Tower />
          <NameSign />
        </>
      )}
      {step >= 2 && (
        <>
          <Trackside />
          <SkillWall />
          <Gates />
          <CareerTower />
        </>
      )}
      {step >= 3 && (
        <>
          <Monogram />
          <Fins />
          <Tunnel />
          <Field />
          <Ramp />
          <BoostStrip />
        </>
      )}
      {step >= 4 && (
        <>
          <Overture />
          <FirstLight />
          <Driver stick={stick} />
          <OtherCars />
          <CarTrails />
          {LIT && <SprayMount />}
        </>
      )}
      {step >= STEPS && <CompileAhead onDone={onCompiled} />}
    </>
  );
}

/** The lit look, once its chunk has arrived. */
function LookChunk({ onReady }: { onReady: () => void }) {
  const Look = useChunk(loadLook);
  return Look && createElement(Look, { onReady });
}

/**
 * The `?perf` overlay: draw calls, triangles, mean and p95 frame interval and the pixel ratio,
 * written straight into an `<output>` twice a second (no React state), and onto its `data-*`
 * attributes for scripts, with `data-triangles`, `data-geometries`, `data-textures` and the
 * car's `data-x`, `data-z`, `data-speed`, `data-zone` and `data-other-along`.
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
    el.dataset.triangles = String(r.triangles);
    el.dataset.geometries = String(r.geometries);
    el.dataset.textures = String(r.textures);
    el.dataset.mean = mean;
    el.dataset.p95 = p95;
    el.dataset.dpr = String(r.dpr);
    el.dataset.x = r.x.toFixed(2);
    el.dataset.z = r.z.toFixed(2);
    el.dataset.speed = r.speed.toFixed(2);
    el.dataset.zone = r.zone;
    el.dataset.otherAlong = r.otherAlong.toFixed(1);
  }, []);
  return { output, report };
}

/**
 * The renderer exists. Outside development it does not ask the graphics driver for each
 * program's log: three asks three times a program, and each answer stops the page.
 */
function onCanvas({ gl }: { gl: WebGLRenderer }) {
  reached('canvas');
  gl.debug.checkShaderErrors = import.meta.env.DEV;
}

/**
 * Compiles every material in the scene once it has mounted, in parallel where the browser allows
 * (`compileAsync`), and calls `onDone` when they are ready: the scene draws nothing before then.
 * three otherwise compiles a material the first time it is drawn and waits for it, which stopped
 * the page for the whole of the first frame, and again each time a new part came into view.
 * Mounted in the last step (`Parts`), so the scene is whole when its effect runs. Renders nothing.
 */
function CompileAhead({ onDone }: { onDone: () => void }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    reached('mounted');
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      reached('compiled');
      onDone();
    };
    // The lit look draws the scene into a target, not onto the canvas, and three builds a
    // different program for each; compile the one this tier draws.
    const target = LIT ? new WebGLRenderTarget(1, 1) : null;
    gl.setRenderTarget(target);
    // A material it misses compiles when it is first drawn, as before.
    gl.compileAsync(scene, camera).then(finish, finish);
    gl.setRenderTarget(null);
    target?.dispose();
    const limit = setTimeout(finish, COMPILE_WAIT_MS);
    return () => clearTimeout(limit);
  }, [gl, scene, camera, onDone]);
  return null;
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
