import type { CareerStop, Profile } from '../content/types.ts';

/**
 * The schema.org `Person` that `index.html` carries as JSON-LD, so search engines can read who
 * the page is about. Everything in it comes from the resume content; nothing is typed here.
 * `worksFor` is the current role's organisation, if there is a current role.
 */
export function personLd(
  profile: Pick<Profile, 'name' | 'title' | 'location' | 'summary' | 'links'>,
  career: readonly Pick<CareerStop, 'organisation' | 'end'>[],
  homepage: string,
): Record<string, unknown> {
  const current = career.findLast((stop) => stop.end === null);
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: profile.name,
    jobTitle: profile.title,
    description: profile.summary,
    url: homepage,
    homeLocation: { '@type': 'Place', name: profile.location },
    ...(current ? { worksFor: { '@type': 'Organization', name: current.organisation } } : {}),
    sameAs: profile.links.map((link) => link.href),
  };
}

/**
 * `value` as JSON safe to place inside a `<script>` element: `<` is escaped, so no text in it
 * can close the element or open a comment.
 */
export function scriptJson(value: unknown): string {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}
