import { expect, test } from '@playwright/test';
import { CAREER, PROFILE } from '../src/content/resume.ts';

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the built page is the whole resume', { tag: '@critical' }, async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: PROFILE.name })).toBeVisible();
    for (const name of ['Career', 'Skills', 'Contact']) {
      await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
    }
    for (const stop of CAREER) {
      await expect(
        page.getByRole('heading', { level: 3, name: stop.role, exact: true }),
      ).toBeVisible();
    }
    // The projects are shown only in the scene.
    await expect(page.locator('#projects')).toHaveCount(0);
    for (const link of PROFILE.links) {
      await expect(page.getByRole('link', { name: link.text })).toHaveAttribute('href', link.href);
    }
    // Styled, not bare markup: the stylesheet is in the page itself.
    await expect(page.locator('main.resume')).toHaveCSS('max-width', '992px');
    // Nothing that needs a script is offered.
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(page.getByRole('link', { name: '3D view' })).toHaveCount(0);
    await expect(page.locator('.scene-loader')).toBeHidden();

    // A link to a place still shows the resume.
    await page.goto('/#/career/hovrtek');
    await expect(page.getByRole('heading', { level: 2, name: 'Career' })).toBeVisible();
  });
});

test(
  'with JavaScript the page takes over the built markup without a warning',
  { tag: '@critical' },
  async ({ page }) => {
    for (const address of ['/?plain', '/#/career/hovrtek']) {
      const errors: string[] = [];
      const listen = (m: { type: () => string; text: () => string }) => {
        if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text());
      };
      page.on('console', listen);
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(address);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(new RegExp(PROFILE.name));
      if (address.includes('plain')) {
        await expect(page.getByRole('link', { name: '3D view' })).toBeVisible();
      } else {
        await expect(page.locator('canvas')).toBeVisible();
        // The resume has given way to the scene.
        await expect(page.getByRole('heading', { level: 2, name: 'Skills' })).toHaveCount(0);
      }
      expect(errors.filter((e) => /hydrat|did not match|#4\d\d/i.test(e))).toEqual([]);
      page.off('console', listen);
    }
  },
);
