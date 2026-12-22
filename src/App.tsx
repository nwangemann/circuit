import { createElement, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { prefersReducedMotion } from './state/motion.ts';
import { isEngaged, subscribeEngaged, watchEngagement } from './state/engaged.ts';
import { lastStageAt } from './state/stages.ts';
import { openScene, sceneVisibility, subscribeVisibility } from './state/visibility.ts';
import { Resume } from './ui/Resume.tsx';
import { SceneBoundary } from './ui/SceneBoundary.tsx';
import { SceneLoader } from './ui/SceneLoader.tsx';
import { useChunk } from './ui/useChunk.ts';

const IN_BROWSER = typeof window !== 'undefined';
/** `?plain` shows the plain resume in place of the scene. */
const PLAIN = IN_BROWSER && new URLSearchParams(window.location.search).has('plain');

/**
 * The visitor has asked the browser to save data, or the connection is very slow: the script in
 * `index.html` found so, and the scene is offered, with its size, in place of being fetched.
 */
const OFFER = IN_BROWSER && document.documentElement.classList.contains('scene-offer');

// The scene's interface and the scene itself (three, React Three Fiber) are their own chunks,
// so the resume never waits for them (ADR 3). Both start loading at once.
const loadWorld = () => import('./ui/World.tsx');
function loadScene() {
  void loadWorld();
  void import('./scene/Scene.tsx');
}
if (IN_BROWSER && !PLAIN && !OFFER) loadScene();

const never = () => () => {};
const NOT_YET = { pageHidden: false, contextLost: false, ready: false, drawn: false } as const;
const notEngaged = () => false;
/** How long the resume and the scene take to cross-fade, in milliseconds (`index.css`). */
const FADE_MS = 600;
/** The same under reduced motion: a short fade of opacity, which moves nothing. */
const FADE_REDUCED_MS = 300;
/** How long the sign says the scene is about to open before it opens by itself. */
const CUE_MS = 600;
/** A scene ready sooner than this after navigation opens with no sign at all (`index.css`). */
const QUIET_MS = 400;
/** When the sign first says more than its lamps do, and when it offers a way out of the wait. */
const WORDS_MS = 4000;
const CHOICE_MS = 10_000;
/** A start that reaches no new stage for this long, in a page that can be seen, has failed. */
const STALL_MS = 30_000;
/** How far the wait has come: lamps only, words, or the choice (answered, it is words again). */
type Waited = 'lamps' | 'words' | 'choice';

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
  // Held back until the visitor asks for it, where the scene is only offered.
  const [held, setHeld] = useState(OFFER);
  // When the wait began, in `performance.now()` milliseconds: navigation, or the asking.
  const [since, setSince] = useState(0);
  const [waited, setWaited] = useState<Waited>('lamps');
  const { pageHidden, contextLost, ready, drawn } = useSyncExternalStore(
    subscribeVisibility,
    sceneVisibility,
    () => NOT_YET,
  );
  const engaged = useSyncExternalStore(subscribeEngaged, isEngaged, notEngaged);
  const gone = useResumeGone(drawn);
  const printing = usePrinting();
  const scene = started && !PLAIN && !failed && !held;
  const resume = !scene || contextLost || !gone || printing;
  // Fading out under the scene: still drawn for a moment, but no longer there to focus or read.
  const leaving = scene && drawn && !contextLost && !printing;
  // The loading sign is in the first render (and so in the built page), and stays until the
  // resume has gone. The page shows it only while the scene is really on its way: the class the
  // script in `index.html` set comes off as soon as the scene will not load or has arrived.
  // After a failed start it stays, to say so in one line; where no sign ever showed (no WebGL),
  // none shows then either. Where the scene is offered, the sign is the offer.
  const loader = !started || (scene && !gone) || failed || (held && !PLAIN);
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
    // Ready before the sign has shown: a sign that flashed for a few frames would read as a
    // fault, so there is none and no cue.
    if (!since && performance.now() < QUIET_MS) {
      document.documentElement.classList.remove('scene-loading');
      openScene();
      return;
    }
    const timer = setTimeout(openScene, CUE_MS);
    return () => clearTimeout(timer);
  }, [cue, since]);
  // A long wait: words at 4 s, then a way out of it at 10 s.
  useEffect(() => {
    if (!scene || ready) return;
    const at = (ms: number, next: Waited) =>
      setTimeout(() => setWaited(next), Math.max(0, since + ms - performance.now()));
    const words = at(WORDS_MS, 'words');
    const choice = at(CHOICE_MS, 'choice');
    return () => {
      clearTimeout(words);
      clearTimeout(choice);
    };
  }, [scene, ready, since]);
  // A start that has stopped: no new stage for 30 s. A hidden page draws nothing, so its time
  // does not count.
  useEffect(() => {
    if (!scene || ready || pageHidden) return;
    const from = performance.now();
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      const left = STALL_MS - (performance.now() - Math.max(from, lastStageAt()));
      if (left <= 0) setFailed(true);
      else timer = setTimeout(check, left);
    };
    timer = setTimeout(check, STALL_MS);
    return () => clearTimeout(timer);
  }, [scene, ready, pageHidden]);
  // Opened with the sign's button, which then leaves the page: focus goes on to the scene.
  const asked = useRef(false);
  useEffect(() => {
    if (!gone || !asked.current) return;
    asked.current = false;
    document.querySelector<HTMLElement>('.world a[href], .world button')?.focus();
  }, [gone]);
  // The sign's button: load the offered scene, open the ready one, or keep waiting.
  const act = () => {
    if (held) {
      asked.current = true;
      document.documentElement.classList.replace('scene-offer', 'scene-loading');
      document.documentElement.classList.add('scene-asked');
      setSince(performance.now());
      loadScene();
      setHeld(false);
    } else if (ready) {
      asked.current = true;
      openScene();
    } else setWaited('words');
  };
  const phase = failed
    ? 'failed'
    : held
      ? 'offer'
      : drawn
        ? 'open'
        : waiting
          ? 'waiting'
          : cue
            ? 'cue'
            : waited === 'lamps'
              ? 'loading'
              : waited;
  useEffect(() => {
    if (started && !loader) document.documentElement.classList.remove('scene-loading');
  }, [started, loader]);
  return (
    <>
      {loader && <SceneLoader phase={phase} onAct={act} />}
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
