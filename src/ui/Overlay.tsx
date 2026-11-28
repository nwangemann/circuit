import { useSyncExternalStore } from 'react';
import { projectIndex, stopIndex } from '../state/known.ts';
import { currentRoute, subscribeRoute } from '../state/route.ts';
import { ContactCard } from './ContactCard.tsx';
import { KeyHelp } from './KeyHelp.tsx';
import { PlaceButton } from './PlaceButton.tsx';
import { ProjectList, ProjectPanel } from './ProjectPanel.tsx';
import { CareerPanel, StopPanel } from './StopPanel.tsx';

/**
 * Everything shown only over the scene: the panel for the open place, the place button and the key list. It
 * is its own chunk, loaded after the page has painted, so the code that paints the resume stays
 * small.
 */
export default function Overlay() {
  const route = useSyncExternalStore(subscribeRoute, currentRoute);
  return (
    <>
      <PlaceButton />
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
