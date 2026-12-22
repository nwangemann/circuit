import { expect, test, type Page } from '@playwright/test';
import { PROJECTS } from '../../src/content/projects.ts';
import { PROFILE } from '../../src/content/resume.ts';

// The build as GitHub Pages serves it, under `/circuit/` (ADR 9): every request stays under the
// base and succeeds, the scene starts, deep links open, and a project's screenshots load.

const ORIGIN = 'http://localhost:4180';

/** Records every request that failed or left the `/circuit/` base. */
function watch(page: Page) {
  const problems: string[] = [];
  page.on('response', (r) => {
    const url = new URL(r.url());
    if (url.origin !== ORIGIN) return;
    if (!url.pathname.startsWith('/circuit/')) problems.push(`outside the base: ${url.pathname}`);
    else if (r.status() >= 400) problems.push(`${r.status()} ${url.pathname}`);
  });
  page.on('requestfailed', (r) => problems.push(`failed: ${r.url()}`));
  page.on('pageerror', (e) => problems.push(`error: ${e.message}`));
  return problems;
}

test('the page, its icon and the scene load from the base', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/circuit/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Nathan Wangemann/);
  const icon = await page.locator('link[rel="icon"]').getAttribute('href');
  expect(icon).toMatch(/^\/circuit\//);
  expect((await page.request.get(icon!)).ok()).toBe(true);
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.locator('.resume-layer')).toHaveCount(0);
  await page.waitForLoadState('networkidle');
  // The build wrote the JSON-LD Person, naming the Pages address.
  const ld = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').textContent()) ?? '',
  ) as { '@type': string; name: string; url: string };
  expect(ld['@type']).toBe('Person');
  expect(ld.name).toBe(PROFILE.name);
  expect(ld.url).toBe('https://nwangemann.github.io/circuit/');
  expect(problems).toEqual([]);
});

test('a deep link opens its place under the base', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/circuit/#/career/hovrtek');
  await expect(page.getByRole('complementary', { name: 'Career stop' })).toBeVisible();
  await expect(page).toHaveURL(/\/circuit\/#\/career\/hovrtek$/);
  await page.goto('/circuit/#/contact');
  // In the panel: the plain resume has the same link and may still be fading out.
  const contact = page.getByRole('complementary', { name: 'Contact' });
  await expect(contact.getByRole('link', { name: /github\.com\/nwangemann/ })).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(problems).toEqual([]);
});

test("a project's screenshots load from the base", async ({ page }) => {
  const project = PROJECTS.find((p) => p.screenshots.length > 0)!;
  const problems = watch(page);
  const loaded = new Set<string>();
  page.on('response', (r) => {
    if (r.url().includes('/screenshots/') && r.ok()) loaded.add(new URL(r.url()).pathname);
  });
  await page.goto(`/circuit/#/projects/${project.name}`);
  const gallery = page.getByRole('region', { name: `Screenshots of ${project.title}` });
  const first = gallery.getByRole('img').first();
  await first.scrollIntoViewIfNeeded();
  await expect(first).toHaveJSProperty('complete', true);
  await expect(first).toHaveJSProperty('naturalWidth', project.screenshots[0]!.width);
  expect(loaded).toContain(`/circuit/${project.screenshots[0]!.src}`);
  expect(problems).toEqual([]);
});

test('the plain resume works under the base', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/circuit/?plain');
  await expect(page.getByRole('heading', { level: 2, name: 'Skills' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(problems).toEqual([]);
});
