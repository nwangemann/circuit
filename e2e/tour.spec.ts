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
 * Share of the canvas taken by its most common color, from a screenshot decoded by the browser
 * itself (no image library). A string script: e2e/ is type-checked without the DOM library.
 */
/** Records in the page anything the Content Security Policy refuses (ADR 18). */
const RECORD_VIOLATIONS =
  "window.violations = []; document.addEventListener('securitypolicyviolation', (e) => window.violations.push(e.violatedDirective + ' ' + e.blockedURI));";

const flatShare = (png: Buffer) => `(async () => {
  // Decoded from bytes, not a data: URL, which the page's Content Security Policy refuses.
  const bytes = Uint8Array.from(atob('${png.toString('base64')}'), (ch) => ch.charCodeAt(0));
  const img = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  const { data } = g.getImageData(0, 0, c.width, c.height);
  const counts = new Map();
  let samples = 0;
  // Every 7th pixel, colors rounded to 16 levels a channel.
  for (let i = 0; i < data.length; i += 28) {
    const key = (data[i] >> 4) * 256 + (data[i + 1] >> 4) * 16 + (data[i + 2] >> 4);
    counts.set(key, (counts.get(key) ?? 0) + 1);
    samples++;
  }
  return Math.max(...counts.values()) / samples;
})()`;

/** Collects what a healthy page never produces: console errors, page errors, failed or refused requests. */
function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`page: ${e.message}`));
  page.on('requestfailed', (r) => problems.push(`failed: ${r.url()}`));
  page.on('response', (r) => {
    if (r.status() >= 400) problems.push(`${r.status()}: ${r.url()}`);
  });
  return problems;
}

/**
 * Whether the picture is judged at this place: one of each kind (the landing, Drive, an overview,
 * a stop, a project, contact). A screenshot takes most of a visit's time on a software renderer.
 */
const PICTURED = new Set([
  '',
  ...[
    { space: 'drive' },
    { space: 'career', stop: null },
    { space: 'career', stop: CAREER.at(-1)!.id },
    { space: 'projects', project: PROJECTS[0]!.name },
    { space: 'contact' },
  ].map((r) => formatRoute(r as Route)),
]);

/**
 * At one place: the status line says it, the car is in its box, nothing is refused, and the scene
 * is drawn where the picture is judged.
 */
async function visit(page: Page, route: Route | null, problems: string[]) {
  const link = route ? formatRoute(route) : '';
  const where = link || 'the landing';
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

  await page.waitForTimeout(500);
  expect(await page.evaluate('window.violations'), where).toEqual([]);
  if (PICTURED.has(link)) {
    const share = (await page.evaluate(
      flatShare(await page.locator('canvas').screenshot()),
    )) as number;
    expect(share, `${where}: the canvas is one flat color`).toBeLessThan(0.9);
  }
  expect(problems, where).toEqual([]);
}

// Every place opens with no console errors, and one of each kind is seen to draw a scene. The bare
// address and Drive load on a fresh page; the places are reached as a visitor reaches them, by the
// address changing in the page that is open, so the scene starts twice and not once a place.
const [DRIVE_ROUTE, ...PLACES] = ROUTES;
const HALF = Math.ceil(PLACES.length / 2);
// Two tests, so two workers share the loads.
for (const [name, fresh, then] of [
  ['the landing, then the career', null, PLACES.slice(0, HALF)],
  ['Drive, then the projects and contact', DRIVE_ROUTE!, PLACES.slice(HALF)],
] as const) {
  test(
    `the tour: ${name}: every place opens without errors`,
    { tag: '@critical' },
    async ({ page }) => {
      test.slow();
      const problems = watch(page);
      await page.addInitScript(RECORD_VIOLATIONS);
      await page.goto(`/?perf${fresh ? formatRoute(fresh) : ''}`);
      await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);
      await expect(page.locator('canvas')).toBeVisible();
      // Judge the scene alone: hide the interface drawn over it. (Through each element's style:
      // the page's policy refuses an added <style> element.)
      await page.evaluate(
        "for (const el of document.querySelectorAll('.dock, .plain-link, .perf')) el.style.visibility = 'hidden';",
      );
      await visit(page, fresh, problems);
      for (const route of then) {
        await page.evaluate(`location.hash = ${JSON.stringify(formatRoute(route))}`);
        await visit(page, route, problems);
      }
    },
  );
}

test(
  'the plain page and the About dialog break no rule of the policy',
  { tag: '@critical' },
  async ({ page }) => {
    const problems: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') problems.push(`console: ${m.text()}`);
    });
    await page.addInitScript(RECORD_VIOLATIONS);
    await page.goto('/?plain');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate('window.violations')).toEqual([]);
    await page.goto('/#/career/hovrtek');
    await expect(page.locator('p[role="status"]')).toHaveText(/stop \d of \d$/);
    await page.getByRole('button', { name: 'About' }).click();
    await expect(page.getByRole('dialog', { name: 'About this site' })).toBeVisible();
    expect(problems).toEqual([]);
    expect(await page.evaluate('window.violations')).toEqual([]);
  },
);
