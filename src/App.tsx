import { Suspense, lazy, useMemo } from 'react';
import { PROFILE } from './content/resume.ts';
import { createStick } from './core/steering.ts';
import { Dock } from './ui/Dock.tsx';
import { Resume } from './ui/Resume.tsx';
import { SceneBoundary } from './ui/SceneBoundary.tsx';
import { StatusLine } from './ui/StatusLine.tsx';
import { TitleBlock } from './ui/TitleBlock.tsx';
import { useGestures } from './ui/useGestures.ts';
import { useKeys } from './ui/useKeys.ts';

// The scene (three, React Three Fiber) is its own chunk, so the page does not wait for it (ADR 3).
const Scene = lazy(() => import('./scene/Scene.tsx'));
// The panels and the other controls shown only over the scene are a chunk of their own too.
const Overlay = lazy(() => import('./ui/Overlay.tsx'));

/** `?plain` shows the plain resume in place of the scene. */
const PLAIN = new URLSearchParams(window.location.search).has('plain');

/**
 * The scene with the interface over it: title block, dock, keys, wheel and swipe, the touch stick and the
 * status line. The stick's deflection is one object, shared by the on-screen stick that writes it
 * and the `Driver` that reads it.
 */
function World() {
  useKeys();
  useGestures();
  const stick = useMemo(() => createStick(), []);
  return (
    <>
      <h1 className="visually-hidden">
        {PROFILE.name}, {PROFILE.title}
      </h1>
      <Suspense>
        <Scene stick={stick} />
      </Suspense>
      <TitleBlock />
      <Suspense>
        <Overlay />
      </Suspense>
      <a className="plain-link" href="?plain">
        Plain resume
      </a>
      <Dock />
      <StatusLine />
    </>
  );
}

export function App() {
  if (PLAIN) return <Resume />;
  return (
    // Without WebGL the scene gives way to the plain resume, with no link back to the scene.
    <SceneBoundary fallback={<Resume sceneLink={false} />}>
      <World />
    </SceneBoundary>
  );
}
