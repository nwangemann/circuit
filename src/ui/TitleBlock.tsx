import { useSyncExternalStore } from 'react';
import { PROFILE } from '../content/resume.ts';
import { formatRoute, LANDING } from '../core/route.ts';
import { LANDING_ON } from '../state/look.ts';
import { currentRoute, subscribeRoute } from '../state/route.ts';

/**
 * Who this is, small, in the top left corner at every place: the name and the title. Drive
 * leaves the corner to its key hint, and the landing's title card says it large. With the
 * landing, the name is the way back to it, a link like a site's name in its header. Without
 * it, the corner only repeats the page's heading (the visually hidden `h1` in `App`), so it
 * uses plain paragraphs and is hidden from assistive technology. The summary and the headline
 * facts are at the top of the Career overview.
 */
export function TitleBlock() {
  const route = useSyncExternalStore(subscribeRoute, currentRoute);
  if (route.space === 'drive' || route.space === 'landing') return null;
  if (LANDING_ON) {
    return (
      <section className="title-block" aria-label="About">
        <a className="title-link" href={formatRoute(LANDING)}>
          <span className="title-name">{PROFILE.name}</span>
          <span className="title-role">{PROFILE.title}</span>
        </a>
      </section>
    );
  }
  return (
    <section className="title-block" aria-label="About" aria-hidden>
      <p className="title-name">{PROFILE.name}</p>
      <p className="title-role">{PROFILE.title}</p>
    </section>
  );
}
