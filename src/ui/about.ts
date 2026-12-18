/**
 * The text of the "About this site" panel: what the site is made of, for other engineers. It
 * is about the site, not the person, so it is not part of the resume content (as in trail).
 */
export const ABOUT = {
  title: 'About this site',
  intro:
    'An interactive resume drawn in the browser. The career is a garage beside a small circuit, the projects are bays in the paddock, and the career, skills and contact are always available as a plain page.',
  stack: ['Vite', 'React 19', 'TypeScript', 'three.js', 'React Three Fiber'],
  points: [
    'Everything in the scene is built in code from simple shapes, with text drawn onto canvases: no model, texture or font is downloaded.',
    "The car's handling is a small arcade model written for this site, stepped 120 times a second. There is no physics engine.",
    "The page has no trackers or analytics and calls no other service. After it loads it asks only for a project's screenshots, from this site, when that project's panel is open.",
    'The address is the source of truth for navigation, so every place has a link and Back works.',
    'Without WebGL, and under reduced motion, the content and the controls stay the same.',
  ],
  /** Measured sizes and frame cost, as label and value; filled in from `docs/performance.md`. */
  measured: [
    { label: 'JavaScript before the resume is interactive', value: '72 KB gzipped' },
    { label: 'All JavaScript, with the scene', value: '331 KB gzipped' },
    { label: 'Draw calls, busiest moment, on the high tier', value: '157' },
    { label: 'Frame work, 95th percentile, on a recent laptop', value: 'under 5 ms' },
  ] as readonly { label: string; value: string }[],
  /** Links to the source and the documents; added when the repository is public. */
  links: [] as readonly { label: string; href: string }[],
} as const;
