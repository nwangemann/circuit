import { expect, test, type Locator, type Page } from '@playwright/test';

// While the scene loads over the built-in resume, a row of lamps says it is coming. It must tell
// the truth: there only while the scene is really loading, gone once it has drawn, and never
// there when no scene will come.

/** Holds the scene's chunk back for a while, so the loading state can be looked at. */
async function slowScene(page: Page, ms: number) {
  await page.route(/\/assets\/Scene-[^/]+\.js$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, ms));
    await route.continue();
  });
}

/** The animation of a lamp's lit layer, which is the part that moves. */
function lampAnimation(lamp: Locator): Promise<string> {
  return lamp.evaluate(readLitLayer);
}
// Written as text: these files are type-checked without the DOM's types.
const readLitLayer = new Function(
  'lamp',
  'return getComputedStyle(lamp, "::after").animationName',
) as (lamp: unknown) => string;

test('the loading sign shows before the scene, takes no room, fits a phone and is gone once drawn', async ({
  page,
}) => {
  test.slow();
  await slowScene(page, 2500);
  await page.goto('/');
  const loader = page.locator('.scene-loader');
  await expect(loader).toBeVisible();
  await expect(loader).toHaveAttribute('role', 'status');
  await expect(loader).toHaveText('Loading the 3D scene');
  await expect(loader.locator('.scene-loader-lamps i')).toHaveCount(7);
  // Two stages have happened: the page is here and its own script has run.
  await expect(page.locator('html')).toHaveAttribute('data-stage', '2');
  expect(await lampAnimation(loader.locator('.scene-loader-lamps i').first())).toBe(
    'scene-loader-lamp',
  );
  // The resume is on screen meanwhile, and the sign lies over none of it.
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
  const sign = (await loader.boundingBox())!;
  for (const part of [page.getByRole('navigation', { name: 'On this page' }), heading]) {
    const box = (await part.boundingBox())!;
    expect(sign.y + sign.height, 'the sign is above the resume').toBeLessThanOrEqual(box.y);
  }
  expect(sign.x).toBeGreaterThanOrEqual(0);
  expect(sign.x + sign.width).toBeLessThanOrEqual(page.viewportSize()!.width);

  // The sign takes no room: the resume is laid out the same with it and without it.
  const loading = await heading.boundingBox();

  // The scene arrives: the sign goes, with the resume.
  await expect(page.locator('canvas')).toBeVisible({ timeout: 30_000 });
  await expect(loader).toHaveCount(0);
  await expect(page.locator('.resume-layer')).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveClass(/scene-loading/);

  await page.goto('/?plain');
  await expect(loader).toBeHidden();
  await expect(page.locator('html')).not.toHaveClass(/scene-loading/);
  expect(await page.getByRole('heading', { level: 1 }).boundingBox()).toEqual(loading);
});

test('on a small phone under reduced motion the sign fits the window, and its lamps hold still', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 568 });
  await slowScene(page, 2500);
  await page.goto('/');
  const loader = page.locator('.scene-loader');
  await expect(loader).toBeVisible();
  const sign = (await loader.boundingBox())!;
  expect(sign.x).toBeGreaterThanOrEqual(0);
  expect(sign.x + sign.width).toBeLessThanOrEqual(320);
  const nav = (await page.getByRole('navigation', { name: 'On this page' }).boundingBox())!;
  expect(sign.y + sign.height).toBeLessThanOrEqual(nav.y);
  for (const lamp of await loader.locator('.scene-loader-lamps i').all()) {
    expect(await lampAnimation(lamp)).toBe('none');
  }
  await expect(loader).toHaveText('Loading the 3D scene');
});

test('a visitor who has scrolled the resume keeps it until they open the scene', async ({
  page,
}) => {
  test.slow();
  await slowScene(page, 1500);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.mouse.wheel(0, 400);
  const open = page.getByRole('button', { name: 'Open' });
  await expect(open).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('.scene-loader')).toContainText('The 3D view is ready');
  // The resume is still the page, where the visitor left it.
  await expect(page.locator('.resume-layer')).not.toHaveClass(/leaving/);
  await expect(page.locator('.world')).not.toHaveClass(/ready/);
  await open.click();
  await expect(page.locator('.world')).toHaveClass(/ready/);
  await expect(page.locator('.resume-layer')).toHaveCount(0);
});

test('no loading sign shows where no scene will come: the scene fails, or there is no WebGL', async ({
  page,
}) => {
  await page.route(/\/assets\/Scene-[^/]+\.js$/, (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 2, name: 'Skills' })).toBeVisible();
  await expect(page.locator('.scene-loader')).toBeHidden({ timeout: 30_000 });
  await page.unroute(/\/assets\/Scene-[^/]+\.js$/);

  await page.addInitScript(`
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      if (String(type).startsWith('webgl')) return null;
      return original.call(this, type, ...rest);
    };
  `);
  await page.goto('about:blank');
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('html')).not.toHaveClass(/scene-loading/);
  await page.waitForTimeout(1500);
  await expect(page.locator('.scene-loader')).toBeHidden();
});
