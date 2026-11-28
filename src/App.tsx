import { Suspense, lazy } from 'react';
import { PROFILE } from './content/resume.ts';
import { Dock } from './ui/Dock.tsx';
import { Resume } from './ui/Resume.tsx';
import { SceneBoundary } from './ui/SceneBoundary.tsx';
import { StatusLine } from './ui/StatusLine.tsx';
import { useGestures } from './ui/useGestures.ts';
import { useKeys } from './ui/useKeys.ts';

// The scene (three, React Three Fiber) is its own chunk, so the page does not wait for it (ADR 3).
const Scene = lazy(() => import('./scene/Scene.tsx'));

/** `?plain` shows the plain resume in place of the scene. */
const PLAIN = new URLSearchParams(window.location.search).has('plain');

/** The scene with the interface over it: dock, keys, wheel and swipe, and the status line. */
function World() {
  useKeys();
  useGestures();
  return (
    <>
      <h1 className="visually-hidden">
        {PROFILE.name}, {PROFILE.title}
      </h1>
      <Suspense>
        <Scene />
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
