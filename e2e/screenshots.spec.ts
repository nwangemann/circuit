import { expect, test, type Page } from '@playwright/test';
import { PROJECTS } from '../src/content/projects.ts';

// A project's panel shows the screenshots from its README; nothing else loads them.

const withShots = PROJECTS.filter((p) => p.screenshots.length > 0);
const without = PROJECTS.filter((p) => p.screenshots.length === 0);

/** Collects the paths of the screenshot files the page asks for. */
function watch(page: Page): string[] {
  const asked: string[] = [];
  page.on('request', (r) => {
    const at = r.url().indexOf('/screenshots/');
    if (at >= 0) asked.push(r.url().slice(at + 1));
  });
  return asked;
}

test('no screenshot is loaded in Drive, in career, at the projects overview or on the plain resume', async ({
  page,
}) => {
  const asked = watch(page);
  for (const path of ['/', '/#/drive', '/#/career/extra-space-lead', '/#/projects', '/#/contact']) {
    await page.goto(path);
    await expect(page.locator('canvas')).toBeVisible();
    await page.waitForTimeout(1200);
  }
  await page.goto('/?plain');
  await expect(page.getByRole('heading', { level: 2, name: 'Projects' })).toBeVisible();
  await page.waitForTimeout(500);
  expect(asked).toEqual([]);
});

test('some projects have screenshots', () => {
  expect(withShots.length).toBeGreaterThan(0);
});

// One test per project, so each scene drawn on the CPU has its own time limit.
for (const project of withShots) {
  test(`${project.name}'s panel shows its screenshots, loaded, sized and described`, async ({
    page,
  }) => {
    const asked = watch(page);
    await page.goto(`/#/projects/${project.name}`);
    const gallery = page.getByRole('region', { name: `Screenshots of ${project.title}` });
    await expect(gallery).toBeVisible();
    const pictures = gallery.getByRole('img');
    await expect(pictures).toHaveCount(project.screenshots.length);
    for (const [i, shot] of project.screenshots.entries()) {
      const picture = pictures.nth(i);
      await expect(picture).toHaveAttribute('alt', shot.alt);
      await expect(picture).toHaveAttribute('width', String(shot.width));
      await expect(picture).toHaveAttribute('height', String(shot.height));
      await expect(picture).toHaveAttribute('loading', 'lazy');
      // Bring it into view, as a visitor scrolling the strip would, and it loads.
      await picture.scrollIntoViewIfNeeded();
      await expect(picture).toHaveJSProperty('complete', true);
      await expect(picture).toHaveJSProperty('naturalWidth', shot.width);
      const link = gallery.getByRole('link').nth(i);
      await expect(link).toHaveAttribute('href', new RegExp(`${shot.src}$`));
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
    // Only this project's pictures were asked for.
    for (const path of asked) expect(path).toContain(`screenshots/${project.name}/`);
  });
}

test('a project with no pictures in its README keeps a plain panel', async ({ page }) => {
  test.skip(without.length === 0, 'every project has screenshots');
  const project = without[0]!;
  const asked = watch(page);
  await page.goto(`/#/projects/${project.name}`);
  const panel = page.getByRole('complementary', { name: 'Project' });
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText(project.title);
  await expect(panel.getByRole('region')).toHaveCount(0);
  await expect(panel.getByRole('img')).toHaveCount(0);
  await page.waitForTimeout(800);
  expect(asked).toEqual([]);
});

test('the strip works from the keyboard: Tab reaches each picture, and it shows its focus', async ({
  page,
}) => {
  // A project with wide pictures: its strip is wider than the panel, so there is something to
  // scroll. (Where everything fits, the arrows keep stepping between projects, as elsewhere.)
  const project = withShots.find((p) => p.screenshots.every((s) => s.width > s.height))!;
  expect(project).toBeDefined();
  await page.goto(`/#/projects/${project.name}`);
  const gallery = page.getByRole('region', { name: `Screenshots of ${project.title}` });
  const links = gallery.getByRole('link');
  await expect(links).toHaveCount(project.screenshots.length);
  await links.first().focus();
  for (let i = 0; i < project.screenshots.length; i++) {
    await expect(links.nth(i)).toBeFocused();
    await expect(links.nth(i)).toHaveCSS('outline-style', 'solid');
    await expect(links.nth(i)).toBeInViewport();
    // An arrow key here scrolls the strip; it does not leave the project.
    await page.keyboard.press('ArrowRight');
    await expect(page).toHaveURL(new RegExp(`#/projects/${project.name}$`));
    await page.keyboard.press('Tab');
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  test('the strip scrolls inside the sheet and the page stays its width', async ({ page }) => {
    const project = withShots.find((p) => p.screenshots.length >= 3) ?? withShots[0]!;
    await page.goto(`/#/projects/${project.name}`);
    const gallery = page.getByRole('region', { name: `Screenshots of ${project.title}` });
    await expect(gallery).toBeVisible();
    const strip = gallery.getByRole('list');
    const box = (await strip.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    expect(await page.evaluate('document.documentElement.scrollWidth')).toBeLessThanOrEqual(375);
    // Every picture can be brought into view inside the strip.
    const last = gallery.getByRole('img').last();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    await expect(page).toHaveURL(new RegExp(`#/projects/${project.name}$`));
  });
});
