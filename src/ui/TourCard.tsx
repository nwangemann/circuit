import { useSyncExternalStore } from 'react';
import type { CareerStop } from '../content/types.ts';
import { LAP_ORDER } from '../state/known.ts';
import { subscribeTour, tourState } from '../state/tour.ts';

function years(stop: CareerStop): string {
  const from = stop.start.slice(0, 4);
  if (stop.startOnly) return from;
  const to = stop.end ? stop.end.slice(0, 4) : 'present';
  return from === to ? from : `${from} to ${to}`;
}

/**
 * The showcase lap's card: the role the car is passing, bottom left, see-through like the focus
 * card. It never takes the keyboard and has no link, so driving keys stay the car's.
 */
export function TourCard() {
  const card = useSyncExternalStore(subscribeTour, () => (tourState().on ? tourState().card : -1));
  const stop = LAP_ORDER[card];
  if (!stop) return null;
  return (
    <section className="focus-card tour-card" aria-label="Showcase lap" aria-live="off">
      <p className="panel-eyebrow">
        Lap {card + 1} of {LAP_ORDER.length}
      </p>
      <p className="focus-card-title">{stop.role}</p>
      <p className="focus-card-text">
        {stop.organisation}, {years(stop)}
      </p>
      <p className="focus-card-text">{stop.growth}</p>
    </section>
  );
}
