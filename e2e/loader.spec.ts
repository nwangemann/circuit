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
  // It fades in from 0.4 s, so a scene that is ready sooner shows no sign.
  await expect(loader).toHaveCSS('animation-delay', '0.4s');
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

test('a long wait is given words at 4 s and a way out at 10 s', async ({ page }) => {
  test.slow();
  await slowScene(page, 16_000);
  await page.goto('/');
  const loader = page.locator('.scene-loader');
  await expect(loader).toContainText('The resume below is complete', { timeout: 8000 });
  const keep = page.getByRole('button', { name: 'Keep waiting' });
  await expect(keep).toBeVisible({ timeout: 10_000 });
  await expect(loader).toContainText('Still loading the 3D view');
  await expect(loader.getByRole('link', { name: 'Stay on the plain page' })).toHaveAttribute(
    'href',
    '?plain',
  );
  // The sentences wrap inside a phone's window.
  await page.setViewportSize({ width: 320, height: 568 });
  const sign = (await loader.boundingBox())!;
  expect(sign.x).toBeGreaterThanOrEqual(0);
  expect(sign.x + sign.width).toBeLessThanOrEqual(320);
  await keep.click();
  await expect(keep).toHaveCount(0);
  await expect(loader).toContainText('Loading the 3D scene');
});

test('a visitor who saves data is offered the scene, and nothing of it is fetched until asked', async ({
  page,
}) => {
  test.slow();
  await page.addInitScript(
    'Object.defineProperty(navigator, "connection", { get: () => ({ saveData: true }) })',
  );
  const fetched: string[] = [];
  page.on('request', (request) => {
    if (/\/assets\/(Scene|World)-/.test(request.url())) fetched.push(request.url());
  });
  await page.goto('/');
  const load = page.getByRole('button', { name: 'Load the 3D view, about 300 KB' });
  await expect(load).toBeVisible();
  await expect(page.locator('html')).not.toHaveClass(/scene-loading/);
  await page.waitForTimeout(1500);
  expect(fetched).toEqual([]);
  await load.click();
  await expect(page.locator('.scene-loader')).toContainText('Loading the 3D scene');
  await expect(page.locator('.world')).toHaveClass(/ready/, { timeout: 60_000 });
  expect(fetched.length).toBeGreaterThan(0);
});

test('a scene that fails to load leaves one line saying so; with no WebGL no sign ever shows', async ({
  page,
}) => {
  await page.route(/\/assets\/Scene-[^/]+\.js$/, (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 2, name: 'Skills' })).toBeVisible();
  const loader = page.locator('.scene-loader');
  await expect(loader).toHaveText('The 3D view did not load. The resume below is complete.', {
    timeout: 30_000,
  });
  await expect(loader.locator('.scene-loader-lamps')).toBeHidden();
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
