import { useSyncExternalStore } from 'react';
import { PROFILE } from '../content/resume.ts';
import { hasMoved, subscribeMoved } from '../state/moved.ts';
import { currentRoute, subscribeRoute } from '../state/route.ts';

/**
 * Who this is, over the scene on the home route: name, title, summary and the headline facts.
 * Once the car first moves it shrinks to the name and title in the top left corner, out of the
 * way of driving. The page's heading is the visually hidden `h1` in `App`, so this uses plain
 * paragraphs and is hidden from assistive technology once compact (it then only repeats it).
 */
export function TitleBlock() {
  const route = useSyncExternalStore(subscribeRoute, currentRoute);
  const moved = useSyncExternalStore(subscribeMoved, hasMoved);
  if (route.space !== 'home') return null;
  return (
    <section
      className={moved ? 'title-block compact' : 'title-block'}
      aria-label="About"
      aria-hidden={moved || undefined}
    >
      <p className="title-name">{PROFILE.name}</p>
      <p className="title-role">{PROFILE.title}</p>
      {!moved && (
        <>
          <p className="title-summary">{PROFILE.summary}</p>
          <ul className="title-facts">
            {PROFILE.facts.map((f) => (
              <li key={f.label}>
                <strong>{f.value}</strong> {f.label}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
