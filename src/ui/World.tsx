import { createElement, useMemo, useSyncExternalStore } from 'react';
import { PROFILE } from '../content/resume.ts';
import { createStick } from '../core/steering.ts';
import { helpOpen, setHelpOpen } from '../state/help.ts';
import { currentRoute, subscribeRoute } from '../state/route.ts';
import { AboutPanel } from './AboutPanel.tsx';
import { Dock } from './Dock.tsx';
import { KeyCap } from './KeyCap.tsx';
import { Landing } from './Landing.tsx';
import Overlay from './Overlay.tsx';
import { SoundToggle } from './SoundToggle.tsx';
import { StatusLine } from './StatusLine.tsx';
import { TitleBlock } from './TitleBlock.tsx';
import { useGestures } from './useGestures.ts';
import { useChunk } from './useChunk.ts';
import { useKeys } from './useKeys.ts';

// The scene (three, React Three Fiber) is its own chunk again, loaded alongside this one.
const loadScene = () => import('../scene/Scene.tsx');

/**
 * The scene with the interface over it: title block or, on the landing, the title card, the About and plain-resume links, dock, panels, place button, map, key list,
 * keys, wheel and swipe, the touch stick and the status line. Loaded as its own chunk, after the
 * resume has painted. The stick's deflection is one object, shared by the on-screen stick that
 * writes it and the `Driver` that reads it.
 */
export default function World() {
  useKeys();
  useGestures();
  const stick = useMemo(() => createStick(), []);
  const Scene = useChunk(loadScene);
  const route = useSyncExternalStore(subscribeRoute, currentRoute);
  const landing = route.space === 'landing';
  return (
    <>
      <h1 className="visually-hidden">
        {PROFILE.name}, {PROFILE.title}
      </h1>
      {Scene && createElement(Scene, { stick })}
      <TitleBlock />
      {/* On the landing the title card holds the dock, and Tab reaches it before the corner. */}
      {landing && <Landing />}
      <div className="corner-links">
        <SoundToggle />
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
      {!landing && <Dock />}
      <Overlay />
      <StatusLine />
    </>
  );
}
