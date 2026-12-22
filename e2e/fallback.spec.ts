/// <reference lib="dom" />
// The init script runs in the page, so this file needs the DOM types.
import { expect, test } from '@playwright/test';
import { PROFILE } from '../src/content/resume.ts';
import { contrastFailures } from './contrast.ts';

// A browser without WebGL: the scene cannot start, and the page must still be the whole resume.
test(
  'without WebGL the plain resume stays, with nothing that needs the scene',
  { tag: '@critical' },
  async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...rest: unknown[]
      ) {
        if (type.startsWith('webgl')) return null;
        return (original as (...a: unknown[]) => RenderingContext | null).call(this, type, ...rest);
      } as typeof original;
    });
    await page.goto('/#/career/hovrtek');

    await expect(page.getByRole('heading', { level: 1, name: PROFILE.name })).toBeVisible();
    for (const name of ['Career', 'Skills', 'Contact']) {
      await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
    }
    // Give the scene time to try and fail; the resume must still be there afterward.
    await page.waitForTimeout(2500);
    await expect(page.getByRole('heading', { level: 2, name: 'Skills' })).toBeVisible();
    await expect(page.locator('canvas')).toBeHidden();
    // No dock, no panel, and no way back to a scene that cannot draw.
    await expect(page.getByRole('navigation', { name: 'Sections' })).toBeHidden();
    await expect(page.getByRole('complementary')).toHaveCount(0);
    await expect(page.getByRole('link', { name: '3D view' })).toHaveCount(0);
    // The resume's own links still work.
    await page
      .getByRole('navigation', { name: 'On this page' })
      .getByRole('link', { name: 'Contact' })
      .click();
    await expect(page.getByRole('heading', { level: 2, name: 'Contact' })).toBeInViewport();
    expect(await contrastFailures(page)).toEqual([]);
    expect(errors).toEqual([]);
  },
);
