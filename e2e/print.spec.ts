import { expect, test } from '@playwright/test';
import { PROJECTS } from '../src/content/projects.ts';
import { PROFILE } from '../src/content/resume.ts';

// Printing is the downloadable resume: black on white, no scene or controls, links with their
// addresses. From the scene, the resume is put back on the page for the print.

const BLACK = 'rgb(0, 0, 0)';
const WHITE = 'rgb(255, 255, 255)';

test('the plain resume prints in black on white, with link addresses and no navigation', async ({
  page,
}) => {
  await page.goto('/?plain');
  const print = page.getByRole('button', { name: 'Print or save as PDF' });
  await expect(print).toBeVisible();

  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('html')).toHaveCSS('background-color', WHITE);
  await expect(page.getByRole('heading', { level: 1, name: PROFILE.name })).toHaveCSS(
    'color',
    BLACK,
  );
  await expect(page.getByRole('heading', { level: 2, name: 'Career' })).toHaveCSS('color', BLACK);
  await expect(page.locator('.resume-nav')).toBeHidden();
  await expect(print).toBeHidden();
  // A project's link is followed by its address in print.
  const repository = page.locator(`#project-${PROJECTS[0]!.name} .links a`).first();
  await expect(repository).toHaveCSS('color', BLACK);
  const after = await page.evaluate(
    `getComputedStyle(document.querySelector('#project-${PROJECTS[0]!.name} .links a'), '::after').content`,
  );
  expect(after).toContain(PROJECTS[0]!.url);
  // The contact links already read as addresses.
  await expect(page.getByRole('link', { name: PROFILE.links[0]!.text, exact: true })).toBeVisible();
});

test('the button asks the browser to print', async ({ page }) => {
  await page.addInitScript('window.print = () => { window.printed = true; }');
  await page.goto('/?plain');
  await page.getByRole('button', { name: 'Print or save as PDF' }).click();
  expect(await page.evaluate('window.printed')).toBe(true);
});

test('printing from the scene prints the resume, not the scene', async ({ page }) => {
  await page.goto('/#/career/hovrtek');
  await expect(page.locator('canvas')).toBeVisible();
  const skills = page.getByRole('heading', { level: 2, name: 'Skills' });
  await expect(skills).toHaveCount(0);

  // What the browser does when the visitor prints: the event, then the print layout.
  await page.evaluate("window.dispatchEvent(new Event('beforeprint'))");
  await page.emulateMedia({ media: 'print' });
  await expect(skills).toBeVisible();
  await expect(skills).toHaveCSS('color', BLACK);
  await expect(page.locator('.world')).toBeHidden();
  await expect(page.locator('.resume-layer')).toHaveCSS('opacity', '1');

  await page.emulateMedia({ media: 'screen' });
  await page.evaluate("window.dispatchEvent(new Event('afterprint'))");
  await expect(skills).toHaveCount(0);
  await expect(page.locator('canvas')).toBeVisible();
});
