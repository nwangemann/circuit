import { useSyncExternalStore } from 'react';
import { projectIndex, stopIndex } from '../state/known.ts';
import { currentRoute, subscribeRoute } from '../state/route.ts';
import { ContactCard } from './ContactCard.tsx';
import { DriveHint } from './DriveHint.tsx';
import { FocusCard } from './FocusCard.tsx';
import { TourCard } from './TourCard.tsx';
import { KeyHelp } from './KeyHelp.tsx';
import { LapTime } from './LapTime.tsx';
import { PlaceButton } from './PlaceButton.tsx';
import { ProjectList, ProjectPanel } from './ProjectPanel.tsx';
import { CareerPanel, StopPanel } from './StopPanel.tsx';
import { MiniMap } from './TrackMap.tsx';

/**
 * Everything shown only over the scene and only for some routes or moments: the panel for the
 * open place, the place button, Drive's hint, mini-map, lap time and project in focus, and the
 * key list. Part of the world's chunk
 * (`World.tsx`), which loads after the resume has painted.
 */
export default function Overlay() {
  const route = useSyncExternalStore(subscribeRoute, currentRoute);
  return (
    <>
      <PlaceButton />
      {/* Drive is focused: the key hint, the map and the lap time, and in the paddock the
          project in focus. Nothing else. */}
      {route.space === 'drive' && (
        <>
          <DriveHint />
          <div className="drive-hud">
            <MiniMap />
            <LapTime />
          </div>
          <FocusCard />
        </>
      )}
      <TourCard />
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
