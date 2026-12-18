import { expect, test, type Page } from '@playwright/test';
import { PROJECTS } from '../src/content/projects.ts';
import { CAREER } from '../src/content/resume.ts';
import { describeRoute } from '../src/core/describe.ts';
import { boxFor, zoneAt } from '../src/core/layout.ts';
import { formatRoute, type Route } from '../src/core/route.ts';
import { KNOWN } from '../src/state/known.ts';

/** Every place in the world: Drive, both overviews, each stop, each project, contact. */
const ROUTES: Route[] = [
  { space: 'drive' },
  { space: 'career', stop: null },
  ...CAREER.map((s): Route => ({ space: 'career', stop: s.id })),
  { space: 'projects', project: null },
  ...PROJECTS.map((p): Route => ({ space: 'projects', project: p.name })),
  { space: 'contact' },
];

// Stops are counted in lap order: the first role is stop 1, the current role the last.
const NAMES = { stops: CAREER, projects: PROJECTS };

/**
 * Share of the canvas taken by its most common colour, from a screenshot decoded by the browser
 * itself (no image library). A string script: e2e/ is type-checked without the DOM library.
 */
const flatShare = (png: Buffer) => `(async () => {
  const img = new Image();
  img.src = 'data:image/png;base64,${png.toString('base64')}';
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  const { data } = g.getImageData(0, 0, c.width, c.height);
  const counts = new Map();
  let samples = 0;
  // Every 7th pixel, colours rounded to 16 levels a channel.
  for (let i = 0; i < data.length; i += 28) {
    const key = (data[i] >> 4) * 256 + (data[i + 1] >> 4) * 16 + (data[i + 2] >> 4);
    counts.set(key, (counts.get(key) ?? 0) + 1);
    samples++;
  }
  return Math.max(...counts.values()) / samples;
})()`;

/** Loads one place on a fresh page: no console errors, the status line says it, the car is in its box, the scene is drawn. */
async function tour(page: Page, route: Route | null) {
  const link = route ? formatRoute(route) : '';
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`page: ${e.message}`));
  page.on('requestfailed', (r) => problems.push(`failed: ${r.url()}`));
  page.on('response', (r) => {
    if (r.status() >= 400) problems.push(`${r.status()}: ${r.url()}`);
  });

  await page.goto('about:blank');
  await page.goto(`/?perf${link}`);
  await expect(page.locator('p[role=status]')).toHaveText(
    route ? describeRoute(route, NAMES) : /^Start/,
  );

  // The car is parked in the route's box (in Drive, where it starts: in the garage).
  const box =
    !route || route.space === 'drive'
      ? boxFor({ space: 'career', stop: null }, KNOWN)
      : boxFor(route, KNOWN);
  // The landing's car waits on the grid, outside every place.
  const zone = route ? zoneAt(box.x, box.z, KNOWN) : null;
  await expect(page.locator('output.perf')).toHaveAttribute(
    'data-zone',
    zone ? formatRoute(zone) : '',
  );

  // Judge the scene alone: hide the interface drawn over it, and let the camera settle.
  await page.addStyleTag({ content: '.dock, .plain-link, .perf { visibility: hidden; }' });
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
  await page.waitForTimeout(500);
  const share = (await page.evaluate(flatShare(await canvas.screenshot()))) as number;
  expect(share, `${link || 'the landing'}: the canvas is one flat colour`).toBeLessThan(0.9);

  expect(problems, link || 'the landing').toEqual([]);
  page.removeAllListeners('console');
  page.removeAllListeners('pageerror');
  page.removeAllListeners('requestfailed');
  page.removeAllListeners('response');
}

// Every place loads with no console errors, in two halves so two workers share the loads.
const ALL = [null, ...ROUTES];
const HALF = Math.ceil(ALL.length / 2);
for (const [name, routes] of [
  ['first half of the places', ALL.slice(0, HALF)],
  ['second half of the places', ALL.slice(HALF)],
] as const) {
  test(`the tour: ${name} each load without errors and draw a scene`, async ({ page }) => {
    test.setTimeout(300_000);
    for (const route of routes) await tour(page, route);
  });
}
