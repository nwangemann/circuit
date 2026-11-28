import pinned from './pinned.json' with { type: 'json' };
import type { DioramaKind, PinnedRepo, Project } from './types.ts';

/** The gallery always has this many places, one per wagon. */
export const PROJECT_SLOTS = 6;

/**
 * What the site adds to a pinned repository: a display title, which model its wagon carries
 * and the tags on its card. A repository that is pinned later and has no entry here still
 * appears, with the generic model and tags taken from its language and topics.
 */
const EXTRAS: Readonly<
  Record<string, { title: string; diorama: DioramaKind; tags: readonly string[] }>
> = {
  raindrop: {
    title: 'Raindrop',
    diorama: 'raindrop',
    tags: ['Swift 6', 'SwiftUI', 'MapKit', 'iOS'],
  },
  elemental: {
    title: 'elemental',
    diorama: 'elemental',
    tags: ['TypeScript', 'React Three Fiber', 'three.js', 'WebGL'],
  },
  solar: {
    title: 'solar',
    diorama: 'solar',
    tags: ['TypeScript', 'React Three Fiber', 'three.js', 'NASA data'],
  },
  stellar: {
    title: 'Stellar',
    diorama: 'stellar',
    tags: ['Expo', 'React Native', 'Skia', 'Augmented reality'],
  },
  'bubble-box': {
    title: 'Bubble Box',
    diorama: 'bubble-box',
    tags: ['Expo', 'React Native', 'Skia', 'Shaders'],
  },
  fore: {
    title: 'fore!',
    diorama: 'fore',
    tags: ['Expo', 'React Native Web', 'TanStack Query', 'Playwright'],
  },
};

/** Joins the pinned list with the site's extras. Pure, so tests can pass any list. */
export function toProjects(repos: readonly PinnedRepo[]): Project[] {
  return repos.slice(0, PROJECT_SLOTS).map((repo) => {
    const extra = EXTRAS[repo.name];
    const fallbackTags = [repo.language, ...repo.topics].filter((t): t is string => !!t);
    return {
      ...repo,
      title: extra?.title ?? repo.name,
      diorama: extra?.diorama ?? 'generic',
      tags: (extra?.tags ?? fallbackTags).slice(0, 4),
    };
  });
}

/** The pinned projects, in the order they are pinned on the profile. */
export const PROJECTS: readonly Project[] = toProjects(pinned);
