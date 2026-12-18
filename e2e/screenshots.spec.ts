import { expect, test, type Page } from '@playwright/test';
import { PROJECTS } from '../src/content/projects.ts';

// A project's panel shows the screenshots from its README; nothing else loads them.

const withShots = PROJECTS.filter((p) => p.screenshots.length > 0);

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
  await expect(page.getByRole('heading', { level: 2, name: 'Skills' })).toBeVisible();
  await page.waitForTimeout(500);
  expect(asked).toEqual([]);
});

// One project's panel is looked at closely: the markup is the same for every project.
for (const project of withShots.slice(0, 1)) {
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
