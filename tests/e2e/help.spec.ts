import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { WCAG } from './helpers/orders';

// SCRUM-121: customer help, built from the customer guide. Customers see only this, never the admin handbook.

test.describe('Help', () => {
  test('is in the menu, and the index lists the guide page with its description', async ({ page, isMobile }) => {
    await page.goto('/');
    if (isMobile) await page.locator('#menu-toggle').click();
    const nav = page.getByRole('navigation', { name: isMobile ? 'Mobile navigation' : 'Primary navigation' });
    await nav.getByRole('link', { name: 'Help', exact: true }).click();
    await expect(page).toHaveURL(/\/help\/?$/);
    await expect(page.locator('h1')).toHaveText('Help');
    const link = page.getByTestId('help-pages').getByRole('link', { name: 'Your order, start to finish' });
    await expect(link).toBeVisible();
    await expect(page.getByTestId('help-pages')).toContainText('A$60 a paddle');
  });

  test('a help page shows the guide with working pictures, no sideways scroll, and passes the accessibility checks', async ({ page }) => {
    await page.goto('/help/your-order');
    await expect(page.getByTestId('help-article').locator('h1')).toHaveText('Your order, start to finish');
    await expect(page.getByRole('heading', { name: '4. Pay', level: 2 })).toBeVisible();
    const imgs = page.getByTestId('help-article').locator('img');
    expect(await imgs.count()).toBe(7);
    for (let i = 0; i < 7; i++) {
      await imgs.nth(i).scrollIntoViewIfNeeded();
      await expect.poll(() => imgs.nth(i).evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
      expect(((await imgs.nth(i).getAttribute('alt')) ?? '').length, 'every picture has alt text').toBeGreaterThan(3);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });

  test('the index passes the accessibility checks', async ({ page }) => {
    await page.goto('/help');
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });

  test('has no admin pages: the handbook and troubleshooting do not exist here, and nothing links to them', async ({ page, request }) => {
    for (const path of ['/help/troubleshooting', '/help/direct-order', '/admin', '/admin/docs', '/help/admin-handbook/troubleshooting']) {
      const res = await request.get(path, { failOnStatusCode: false });
      expect(res.status(), path).toBe(404);
    }
    await page.goto('/help/your-order');
    expect(await page.locator('a[href*="admin"], a[href*="troubleshooting"]').count()).toBe(0);
    const sitemap = await (await request.get('/sitemap.xml')).text();
    expect(sitemap).toContain('/help/your-order/');
    expect(sitemap).not.toMatch(/admin|troubleshooting|direct-order/);
  });
});
