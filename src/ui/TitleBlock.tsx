import { useSyncExternalStore } from 'react';
import { PROFILE } from '../content/resume.ts';
import { formatRoute, LANDING } from '../core/route.ts';
import { currentRoute, subscribeRoute } from '../state/route.ts';

/**
 * Who this is, small, in the top left corner at every place: the name and the title. Drive
 * leaves the corner to its key hint, and the landing's title card says it large. The name is the
 * way back to the landing, a link like a site's name in its header. The summary and the headline
 * facts are at the top of the Career overview.
 */
export function TitleBlock() {
  const route = useSyncExternalStore(subscribeRoute, currentRoute);
  if (route.space === 'drive' || route.space === 'landing') return null;
  return (
    <section className="title-block" aria-label="About">
      <a className="title-link" href={formatRoute(LANDING)}>
        <span className="title-name">{PROFILE.name}</span>
        <span className="title-role">{PROFILE.title}</span>
      </a>
    </section>
  );
}
