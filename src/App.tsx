import { createElement, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { prefersReducedMotion } from './state/motion.ts';
import { isEngaged, subscribeEngaged, watchEngagement } from './state/engaged.ts';
import { openScene, sceneVisibility, subscribeVisibility } from './state/visibility.ts';
import { Resume } from './ui/Resume.tsx';
import { SceneBoundary } from './ui/SceneBoundary.tsx';
import { SceneLoader } from './ui/SceneLoader.tsx';
import { useChunk } from './ui/useChunk.ts';

const IN_BROWSER = typeof window !== 'undefined';
/** `?plain` shows the plain resume in place of the scene. */
const PLAIN = IN_BROWSER && new URLSearchParams(window.location.search).has('plain');

// The scene's interface and the scene itself (three, React Three Fiber) are their own chunks,
// so the resume never waits for them (ADR 3). Both start loading at once.
const loadWorld = () => import('./ui/World.tsx');
if (IN_BROWSER && !PLAIN) {
  void loadWorld();
  void import('./scene/Scene.tsx');
}

const never = () => () => {};
const NOT_YET = { pageHidden: false, contextLost: false, ready: false, drawn: false } as const;
const notEngaged = () => false;
/** How long the resume and the scene take to cross-fade, in milliseconds (`index.css`). */
const FADE_MS = 600;
/** The same under reduced motion: a short fade of opacity, which moves nothing. */
const FADE_REDUCED_MS = 300;
/** How long the sign says the scene is about to open before it opens by itself. */
const CUE_MS = 600;

/**
 * False in the prerendered markup and in the first render in the browser, which must match it;
 * true from then on.
 */
function useStarted(): boolean {
  return useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
}

/** True once the resume should be gone: a moment after the scene drew, for the cross-fade. */
function useResumeGone(drawn: boolean): boolean {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!drawn) return;
    const timer = setTimeout(
      () => setGone(true),
      prefersReducedMotion() ? FADE_REDUCED_MS : FADE_MS,
    );
    return () => clearTimeout(timer);
  }, [drawn]);
  return gone;
}

/**
 * True while the browser is printing. The resume is put back on the page for it, before the
 * browser takes its picture, so printing from the scene gives the resume too.
 */
function usePrinting(): boolean {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    // Rendered at once: the browser lays the page out for print as soon as this returns.
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);
  return printing;
}

/** The scene and its interface, once their chunk has arrived (`useChunk` says why not `lazy`). */
function WorldChunk() {
  const World = useChunk(loadWorld);
  return World && createElement(World);
}

/**
 * The page. Its first render is the plain resume and nothing else: that is what is built into
 * `index.html` (ADR 7), so the resume shows before any script runs and without scripts. Then
 * the scene loads over it, and when the scene has drawn its first frame the resume fades out
 * and leaves the page. It comes back whenever the scene cannot draw: no WebGL, a failed load,
 * or a lost graphics context, and while the page is being printed. With `?plain` the scene
 * never loads. While the scene loads, a small row of lamps says so (`SceneLoader`).
 */
export function App() {
  const started = useStarted();
  const [failed, setFailed] = useState(false);
  const { contextLost, ready, drawn } = useSyncExternalStore(
    subscribeVisibility,
    sceneVisibility,
    () => NOT_YET,
  );
  const engaged = useSyncExternalStore(subscribeEngaged, isEngaged, notEngaged);
  const gone = useResumeGone(drawn);
  const printing = usePrinting();
  const scene = started && !PLAIN && !failed;
  const resume = !scene || contextLost || !gone || printing;
  // Fading out under the scene: still drawn for a moment, but no longer there to focus or read.
  const leaving = scene && drawn && !contextLost && !printing;
  // The loading sign is in the first render (and so in the built page), and stays until the
  // resume has gone. The page shows it only while the scene is really on its way: the class the
  // script in `index.html` set comes off as soon as the scene will not load or has arrived.
  const loader = !started || (scene && !gone);
  // The scene is ready behind the resume. A visitor who has not touched the page is told it is
  // about to open, and then it opens; one who is using the resume keeps it until they ask.
  const cue = scene && ready && !drawn && !engaged;
  const waiting = scene && ready && !drawn && engaged;
  // Asked once, as the scene becomes ready: a cue that has begun is not called off.
  useEffect(() => {
    if (!scene || ready) return;
    return watchEngagement();
  }, [scene, ready]);
  useEffect(() => {
    if (!cue) return;
    const timer = setTimeout(openScene, CUE_MS);
    return () => clearTimeout(timer);
  }, [cue]);
  // Opened with the sign's button, which then leaves the page: focus goes on to the scene.
  const asked = useRef(false);
  useEffect(() => {
    if (!gone || !asked.current) return;
    asked.current = false;
    document.querySelector<HTMLElement>('.world a[href], .world button')?.focus();
  }, [gone]);
  const open = () => {
    asked.current = true;
    openScene();
  };
  const phase = drawn ? 'open' : waiting ? 'waiting' : cue ? 'cue' : 'loading';
  useEffect(() => {
    if (started && !loader) document.documentElement.classList.remove('scene-loading');
  }, [started, loader]);
  return (
    <>
      {loader && <SceneLoader phase={phase} onOpen={open} />}
      {resume && (
        <div className={leaving ? 'resume-layer leaving' : 'resume-layer'} inert={leaving}>
          {/* The way back to the scene is offered only where there is a scene to go back to. */}
          <Resume sceneLink={started && PLAIN} printButton={started} />
        </div>
      )}
      {scene && (
        <SceneBoundary onFail={() => setFailed(true)}>
          {/* The same element either way, so hiding never remounts the scene. */}
          <div className={drawn ? 'world ready' : 'world'} hidden={contextLost}>
            <WorldChunk />
          </div>
        </SceneBoundary>
      )}
    </>
  );
}
