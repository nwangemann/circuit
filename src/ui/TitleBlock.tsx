import { useSyncExternalStore } from 'react';
import { PROFILE } from '../content/resume.ts';
import { hasMoved, subscribeMoved } from '../state/moved.ts';
import { currentRoute, subscribeRoute } from '../state/route.ts';
import { Hint } from './Hint.tsx';

/**
 * Who this is, over the scene on the home route. In the first view the name stands in the scene
 * (on the garage's back wall), and so does the title (on the
 * screen under it), so the block carries the summary, the headline facts and the hint, in a card clear of the car and the name wall: bottom left on a wide window,
 * across the foot of an upright phone under the garage. Once the car first moves it shrinks to
 * the name and title in the top left corner, out of the way of driving. The page's heading is
 * the visually hidden `h1` in `App`, so this uses plain paragraphs and is hidden from assistive
 * technology once compact (it then only repeats the heading).
 */
export function TitleBlock() {
  const route = useSyncExternalStore(subscribeRoute, currentRoute);
  const moved = useSyncExternalStore(subscribeMoved, hasMoved);
  if (route.space !== 'home') return null;
  if (moved) {
    return (
      <section className="title-block compact" aria-label="About" aria-hidden>
        <p className="title-name">{PROFILE.name}</p>
        <p className="title-role">{PROFILE.title}</p>
      </section>
    );
  }
  return (
    <section className="title-block" aria-label="About">
      <p className="title-summary">{PROFILE.summary}</p>
      <ul className="title-facts">
        {PROFILE.facts.map((f) => (
          <li key={f.label}>
            <strong>{f.value}</strong> {f.label}
          </li>
        ))}
      </ul>
      <Hint />
    </section>
  );
}
