import { Suspense, lazy, useMemo } from 'react';
import { PROFILE } from '../content/resume.ts';
import { createStick } from '../core/steering.ts';
import { helpOpen, setHelpOpen } from '../state/help.ts';
import { AboutPanel } from './AboutPanel.tsx';
import { Dock } from './Dock.tsx';
import { KeyCap } from './KeyCap.tsx';
import Overlay from './Overlay.tsx';
import { StatusLine } from './StatusLine.tsx';
import { TitleBlock } from './TitleBlock.tsx';
import { useGestures } from './useGestures.ts';
import { useKeys } from './useKeys.ts';

// The scene (three, React Three Fiber) is its own chunk again, loaded alongside this one.
const Scene = lazy(() => import('../scene/Scene.tsx'));

/**
 * The scene with the interface over it: title block, the About and plain-resume links, dock, panels, place button, map, key list,
 * keys, wheel and swipe, the touch stick and the status line. Loaded as its own chunk, after the
 * resume has painted. The stick's deflection is one object, shared by the on-screen stick that
 * writes it and the `Driver` that reads it.
 */
export default function World() {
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
      <div className="corner-links">
        <button
          type="button"
          className="about-button keys-button"
          aria-keyshortcuts="?"
          onClick={() => setHelpOpen(!helpOpen())}
        >
          Keys <KeyCap>?</KeyCap>
        </button>
        <AboutPanel />
        <a className="plain-link" href="?plain">
          Plain resume
        </a>
      </div>
      {/* The dock comes before the panels in the page, so Tab reaches the sections first. */}
      <Dock />
      <Overlay />
      <StatusLine />
    </>
  );
}
