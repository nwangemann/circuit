import { useSyncExternalStore } from 'react';
import { hasMoved, subscribeMoved } from '../state/moved.ts';
import { projectIndex, stopIndex } from '../state/known.ts';
import { currentRoute, subscribeRoute } from '../state/route.ts';
import { ContactCard } from './ContactCard.tsx';
import { KeyHelp } from './KeyHelp.tsx';
import { PlaceButton } from './PlaceButton.tsx';
import { ProjectList, ProjectPanel } from './ProjectPanel.tsx';
import { CareerPanel, StopPanel } from './StopPanel.tsx';
import { MiniMap } from './TrackMap.tsx';

/**
 * Everything shown only over the scene: the panel for the open place, the place button, the mini-map and the key list. It
 * is its own chunk, loaded after the page has painted, so the code that paints the resume stays
 * small.
 */
export default function Overlay() {
  const route = useSyncExternalStore(subscribeRoute, currentRoute);
  const moved = useSyncExternalStore(subscribeMoved, hasMoved);
  return (
    <>
      <PlaceButton />
      {/* The map shows once the visitor is driving: the first view is left clear. */}
      {route.space === 'home' && moved && <MiniMap />}
      <KeyHelp />
      {route.space === 'career' &&
        (route.stop ? (
          <StopPanel key={route.stop} route={route} index={stopIndex(route.stop)} />
        ) : (
          <CareerPanel route={route} />
        ))}
      {route.space === 'projects' &&
        (route.project ? (
          <ProjectPanel key={route.project} route={route} index={projectIndex(route.project)} />
        ) : (
          <ProjectList route={route} />
        ))}
      {route.space === 'contact' && <ContactCard route={route} />}
    </>
  );
}
