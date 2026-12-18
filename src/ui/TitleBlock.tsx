import { useSyncExternalStore } from 'react';
import { PROFILE } from '../content/resume.ts';
import { currentRoute, subscribeRoute } from '../state/route.ts';

/**
 * Who this is, small, in the top left corner at every place: the name and the title. Drive
 * leaves the corner to its key hint, and the landing's title card says it large. The page's heading is the visually hidden `h1` in `App`, so
 * this uses plain paragraphs and is hidden from assistive technology (it only repeats the
 * heading). The summary and the headline facts are at the top of the Career overview.
 */
export function TitleBlock() {
  const route = useSyncExternalStore(subscribeRoute, currentRoute);
  if (route.space === 'drive' || route.space === 'landing') return null;
  return (
    <section className="title-block" aria-label="About" aria-hidden>
      <p className="title-name">{PROFILE.name}</p>
      <p className="title-role">{PROFILE.title}</p>
    </section>
  );
}
