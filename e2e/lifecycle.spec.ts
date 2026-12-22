import { expect, test } from '@playwright/test';

// The page scripts are strings: e2e/ is type-checked without the DOM library.
const LOSE_CONTEXT = `window.__lose = document.querySelector('canvas')
  .getContext('webgl2').getExtension('WEBGL_lose_context'); window.__lose.loseContext();`;
const RESTORE_CONTEXT = `window.__lose.restoreContext();`;
const SET_HIDDEN = (hidden: boolean) => `Object.defineProperty(document, 'hidden',
  { configurable: true, get: () => ${hidden} }); document.dispatchEvent(new Event('visibilitychange'));`;

test(
  'a lost WebGL context shows the plain resume and the scene returns with it; a hidden page stops drawing',
  { tag: '@critical' },
  async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // `?perf` counts frames: take the context only once the renderer has drawn, not before it exists.
    await page.goto('/?perf&quality=off#/career');
    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();
    await expect(page.locator('output.perf')).toHaveAttribute('data-frames', /^[1-9]\d*$/);
    // A heading only the plain resume has (the Career panel has its own "Career" heading).
    const resumeHeading = page.getByRole('heading', { level: 2, name: 'Skills' });
    await expect(resumeHeading).toHaveCount(0);

    await page.evaluate(LOSE_CONTEXT);
    await expect(resumeHeading).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Nathan Wangemann' })).toBeVisible();
    await expect(canvas).toBeHidden();
    // No way back to a scene that cannot draw.
    await expect(page.getByRole('link', { name: '3D view' })).toHaveCount(0);

    await page.evaluate(RESTORE_CONTEXT);
    await expect(canvas).toBeVisible();
    await expect(resumeHeading).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible();
    expect(errors).toEqual([]);

    // A hidden page stops drawing frames, and drawing resumes when it shows.
    await page.goto('/?perf&quality=off#/drive');
    const perf = page.locator('output.perf');
    await expect(perf).toHaveAttribute('data-frames', /\d+/);
    const frames = async () => Number(await perf.getAttribute('data-frames'));

    await page.evaluate(SET_HIDDEN(true));
    // Let any report already due arrive, then the count must hold still.
    await page.waitForTimeout(700);
    const paused = await frames();
    await page.waitForTimeout(1200);
    expect(await frames()).toBe(paused);

    await page.evaluate(SET_HIDDEN(false));
    await expect.poll(frames).toBeGreaterThan(paused);
  },
);
