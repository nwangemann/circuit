import repositories from './repositories.json' with { type: 'json' };
import type { DioramaKind, ProjectRepo, Project, Screenshot } from './types.ts';

/** A project's panel shows at most this many screenshots. */
export const MAX_SCREENSHOTS = 3;

/** The gallery always has this many places, one per wagon. */
export const PROJECT_SLOTS = 6;

/** Screenshots as `scripts/copy-screenshots.mjs` writes them: a phone's, a tall page's and a desktop's. */
const PHONE = { width: 460, height: 1000 } as const;
const PHONE_WIDE = { width: 462, height: 1000 } as const;
const PAGE = { width: 640, height: 1000 } as const;
const DESKTOP = { width: 1280, height: 800 } as const;
const DESKTOP_TALL = { width: 1280, height: 860 } as const;

const shot = (
  repository: string,
  name: string,
  size: { width: number; height: number },
  alt: string,
): Screenshot => ({ src: `screenshots/${repository}/${name}.jpg`, alt, ...size });

/**
 * What the site adds to a listed repository: a display title, which model its wagon carries,
 * the tags on its card, and up to three screenshots taken from its README (the files are
 * copied by `npm run screenshots`; the words are the README's own captions). A repository
 * that is listed and has no entry here still appears, with the generic model, tags taken
 * from its language and topics, and no screenshots.
 */
const EXTRAS: Readonly<
  Record<
    string,
    {
      title: string;
      diorama: DioramaKind;
      tags: readonly string[];
      screenshots?: readonly Screenshot[];
    }
  >
> = {
  soundscape: {
    title: 'soundscape',
    diorama: 'soundscape',
    tags: ['TypeScript', 'React', 'Web Audio', 'Music theory'],
    screenshots: [
      shot(
        'soundscape',
        'analysis',
        PAGE,
        'soundscape showing the key, tempo, chord timeline, melody and explanations for a guitar recording, over its glowing waveform background',
      ),
    ],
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
    screenshots: [
      shot(
        'solar',
        'moon-jump',
        DESKTOP,
        'The figure mid-jump above the Moon, Earth small in the black sky, and a note saying it jumps 6.1 times as high as on Earth',
      ),
      shot(
        'solar',
        'system',
        DESKTOP,
        'The Sun and planets on their orbits, with name labels and a note that distances are compressed',
      ),
      shot(
        'solar',
        'explorer',
        DESKTOP,
        "The explorer's table of all eleven bodies with gravity, diameter, distance, day length and moons",
      ),
    ],
  },
  stellar: {
    title: 'Stellar',
    diorama: 'stellar',
    tags: ['Expo', 'React Native', 'Skia', 'Augmented reality'],
    screenshots: [
      shot(
        'stellar',
        'sky',
        PHONE,
        'The sky screen locked on to Orion: constellation lines, the Moon, a glowing reticle, a card reading Orion, Hunter, brightest line star Rigel, stories from 6 cultures, and the Stars, Constellations and Layers modes',
      ),
      shot(
        'stellar',
        'satellite',
        PHONE,
        'Layers mode with time travel set to 5:41 PM, locked on to the ISS: a card reading ISS (ZARYA), height 419 km, speed 7.7 km/s, sunlit, orbit data 1 day old, and a button for the next pass and details',
      ),
      shot(
        'stellar',
        'pass',
        PHONE,
        'The ISS details screen: next visible pass appearing at 5:38 PM 10 degrees northwest, highest at 5:40 PM 21 degrees north, disappearing at 5:41 PM 19 degrees northeast, and its height, speed and sunlight right now',
      ),
    ],
  },
  'bubble-box': {
    title: 'Bubble Box',
    diorama: 'bubble-box',
    tags: ['Expo', 'React Native', 'Skia', 'Shaders'],
    screenshots: [
      shot(
        'bubble-box',
        'calm',
        PHONE_WIDE,
        'The calm room: a see-through grid box with five bubbles in different styles, one glowing orange, one an eclipse, two half-filled with water, leaving thin trails of light',
      ),
      shot(
        'bubble-box',
        'showdown',
        PHONE_WIDE,
        "A Space showdown: cartoon aliens and astronauts in soap bubbles, two merging into one large bubble, a roster along the top and the line 'Brainiac Bloop vaporises Rocket Rick'",
      ),
      shot(
        'bubble-box',
        '8-ball',
        PHONE_WIDE,
        '8-ball on felt: a rack of fifteen balls at the far end of a green box with six pockets, and a row of the balls to pot along the top',
      ),
    ],
  },
  fore: {
    title: 'fore!',
    diorama: 'fore',
    tags: ['Expo', 'React Native Web', 'TanStack Query', 'Playwright'],
    screenshots: [
      shot(
        'fore',
        'course-day',
        DESKTOP_TALL,
        'fore! at desktop width: the hero card shows 42 °F and overcast in St Andrews over green mowing stripes',
      ),
      shot(
        'fore',
        'course-phone',
        PHONE_WIDE,
        'fore! at phone width: the same hero card stacked in a single column',
      ),
      shot(
        'fore',
        'course-night',
        DESKTOP_TALL,
        'Night variant: dark blue-green stripes and a navy hero card',
      ),
    ],
  },
};

/** Joins the list of repositories with the site's extras. Pure, so tests can pass any list. */
export function toProjects(repos: readonly ProjectRepo[]): Project[] {
  return repos.slice(0, PROJECT_SLOTS).map((repo) => {
    const extra = EXTRAS[repo.name];
    const fallbackTags = [repo.language, ...repo.topics].filter((t): t is string => !!t);
    return {
      ...repo,
      title: extra?.title ?? repo.name,
      diorama: extra?.diorama ?? 'generic',
      tags: (extra?.tags ?? fallbackTags).slice(0, 4),
      screenshots: (extra?.screenshots ?? []).slice(0, MAX_SCREENSHOTS),
    };
  });
}

/** The six projects, in the order of `repositories.json`. */
export const PROJECTS: readonly Project[] = toProjects(repositories);
