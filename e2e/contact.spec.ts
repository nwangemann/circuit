/// <reference lib="dom" />
// The checks read sizes and scroll positions in the page, so this file needs the DOM types.
import { expect, test } from '@playwright/test';
import { PROFILE } from '../src/content/resume.ts';

// Contact has two things to show, and both must be in view the moment it opens: no scrolling,
// no resizing, at every window size, as a side panel or as a bottom sheet.

const SIZES = [
  [1280, 720],
  [320, 568],
] as const;

test('both contact links are whole and in view, with nothing to scroll, on a wide window and a small phone', async ({
  page,
}) => {
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.goto('about:blank');
    await page.goto('/#/contact');
    const panel = page.getByRole('complementary', { name: 'Contact' });
    await expect(panel).toBeVisible();
    await expect(page.locator('.resume-layer')).toHaveCount(0);
    const dock = await page.getByRole('navigation', { name: 'Sections' }).boundingBox();
    const sheet = (await panel.boundingBox())!;

    const links = panel.getByRole('listitem').getByRole('link');
    await expect(links).toHaveCount(PROFILE.links.length);
    const boxes = [];
    for (const [i, link] of PROFILE.links.entries()) {
      const a = links.nth(i);
      await expect(a).toHaveAttribute('href', link.href);
      await expect(a).toHaveAccessibleName(`${link.label}: ${link.text} (opens in a new tab)`);
      await expect(a).toContainText(link.label);
      await expect(a).toContainText(link.text);
      await expect(a).toHaveAttribute('target', '_blank');
      await expect(a).toHaveAttribute('rel', 'noopener noreferrer');
      // Wholly inside the window and inside the panel, with no need to scroll.
      await expect(a).toBeInViewport({ ratio: 1 });
      const box = (await a.boundingBox())!;
      boxes.push(box);
      expect(box.x).toBeGreaterThanOrEqual(sheet.x);
      expect(box.x + box.width).toBeLessThanOrEqual(sheet.x + sheet.width + 0.5);
      expect(box.y).toBeGreaterThanOrEqual(sheet.y);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
      // A thumb-sized target, and its text is not cut off inside it.
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(await a.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      expect(await a.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
      // The dock does not lie over it.
      if (dock) {
        const apart =
          box.y + box.height <= dock.y ||
          box.y >= dock.y + dock.height ||
          box.x + box.width <= dock.x ||
          box.x >= dock.x + dock.width;
        expect(apart, `${link.label} is under the dock`).toBe(true);
      }
    }
    // Side by side, not one under the other.
    expect(Math.abs(boxes[0]!.y - boxes[1]!.y)).toBeLessThan(2);
    expect(boxes[1]!.x).toBeGreaterThan(boxes[0]!.x + boxes[0]!.width - 1);

    // Nothing in the panel scrolls, and the page does not either.
    const body = panel.locator('.panel-body');
    expect(await body.evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    // Close is there, in view, and a real button.
    await expect(panel.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
  }
  await expect(page.locator('a[href^="mailto:"], a[href^="tel:"]')).toHaveCount(0);
});
