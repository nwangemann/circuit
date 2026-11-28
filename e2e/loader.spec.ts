import { expect, test, type Page } from '@playwright/test';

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

test('the loading sign shows before the scene and is gone once it has drawn', async ({ page }) => {
  await slowScene(page, 2500);
  await page.goto('/');
  const loader = page.locator('.scene-loader');
  await expect(loader).toBeVisible();
  await expect(loader).toHaveAttribute('role', 'status');
  await expect(loader).toHaveText('Loading the 3D scene');
  await expect(loader.locator('.scene-loader-lamps i')).toHaveCount(7);
  await expect(loader.locator('.scene-loader-lamps i').first()).toHaveCSS(
    'animation-name',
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

  // The scene arrives: the sign goes, with the resume.
  await expect(page.locator('canvas')).toBeVisible({ timeout: 30_000 });
  await expect(loader).toHaveCount(0);
  await expect(page.locator('.resume-layer')).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveClass(/scene-loading/);
});

test('the sign takes no room: the resume is laid out the same with it and without it', async ({
  page,
}) => {
  await slowScene(page, 2500);
  await page.goto('/');
  await expect(page.locator('.scene-loader')).toBeVisible();
  const loading = await page.getByRole('heading', { level: 1 }).boundingBox();
  await page.goto('/?plain');
  await expect(page.locator('.scene-loader')).toBeHidden();
  const plain = await page.getByRole('heading', { level: 1 }).boundingBox();
  expect(loading).toEqual(plain);
});

test('on a phone the sign fits the window, above the resume', async ({ page }) => {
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
});

test('under reduced motion the lamps hold still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await slowScene(page, 2500);
  await page.goto('/');
  const loader = page.locator('.scene-loader');
  await expect(loader).toBeVisible();
  for (const lamp of await loader.locator('.scene-loader-lamps i').all()) {
    await expect(lamp).toHaveCSS('animation-name', 'none');
  }
  await expect(loader).toHaveText('Loading the 3D scene');
});

test('the plain page shows no loading sign', async ({ page }) => {
  await page.goto('/?plain');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('.scene-loader')).toBeHidden();
  await expect(page.locator('html')).not.toHaveClass(/scene-loading/);
});

test('without WebGL no loading sign ever shows', async ({ page }) => {
  await page.addInitScript(`
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      if (String(type).startsWith('webgl')) return null;
      return original.call(this, type, ...rest);
    };
  `);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('html')).not.toHaveClass(/scene-loading/);
  await expect(page.locator('.scene-loader')).toBeHidden();
  await page.waitForTimeout(1500);
  await expect(page.locator('.scene-loader')).toBeHidden();
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('no loading sign shows', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('.scene-loader')).toBeHidden();
  });
});

test('if the scene fails to load, the sign goes and the resume stays', async ({ page }) => {
  await page.route(/\/assets\/Scene-[^/]+\.js$/, (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 2, name: 'Skills' })).toBeVisible();
  await expect(page.locator('.scene-loader')).toBeHidden({ timeout: 30_000 });
});
