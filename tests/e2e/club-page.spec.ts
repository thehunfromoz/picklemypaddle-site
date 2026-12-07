import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { TOKEN, WCAG } from './helpers/orders';

// SCRUM-95: the club's private page, /club#<token>. The service is mocked; the real link, its emails
// and the card payment through Stripe are Attila's staging walk-through.

const view = {
  active: true, test: true, canPayByCard: true, club: { name: 'Inner West Pickleball Club' },
  batches: [
    { reference: 'PMPB-4K7QX', method: 'pickup', status: 'collected', statusLabel: 'Collected', collectedOn: '2026-12-07', paddleCount: 3, unchangedCount: 0, returnedOn: null, turnaroundDays: 20, expectedBackBy: '2027-01-07', invoice: null },
    { reference: 'PMPB-9ABCD', method: 'post', status: 'invoiced', statusLabel: 'Invoiced', collectedOn: '2026-12-01', paddleCount: 5, unchangedCount: 1, returnedOn: null, turnaroundDays: 10, expectedBackBy: '2026-12-15', invoice: { number: 'PMP-INV-0042', totalCents: 21600, balanceCents: 21600 } },
    { reference: 'PMPB-<img src=x onerror=alert(1)>', method: 'pickup', status: 'returned', statusLabel: 'Returned', collectedOn: '2026-11-02', paddleCount: 2, unchangedCount: 0, returnedOn: '2026-11-14', turnaroundDays: 10, expectedBackBy: null, invoice: null },
  ],
};

test.describe('Club page', () => {
  test('shows the club’s batches and invoices, with the token in the body only; no CSP or accessibility violations', async ({ page }) => {
    let sent: unknown;
    await page.route('**/api/clubs/page', async (route) => {
      sent = route.request().postDataJSON();
      await route.fulfill({ json: view });
    });
    const urls: string[] = [];
    const violations: string[] = [];
    page.on('request', (r) => urls.push(r.url()));
    page.on('console', (m) => /Content.Security.Policy/i.test(m.text()) && violations.push(m.text()));
    await page.goto(`/club#${TOKEN}`);
    await expect(page.getByTestId('club-name')).toHaveText('Inner West Pickleball Club');
    expect(sent).toEqual({ token: TOKEN });
    expect(urls.filter((u) => u.includes(TOKEN))).toEqual([]);
    await expect(page.getByTestId('club-test')).toBeVisible();
    await expect(page.getByTestId('club-summary')).toHaveText('2 batches are with us. A$216.00 to pay.');
    await expect(page.getByTestId('club-turnaround')).toContainText('usually back with you within 10 business days');
    const cards = page.getByTestId('club-batch');
    await expect(cards).toHaveCount(3);
    await expect(page.getByTestId('club-batch-status')).toHaveText(['Collected', 'Invoiced', 'Returned']);
    await expect(cards.nth(0)).toContainText('7 December 2026: 3 paddles');
    await expect(cards.nth(1)).toContainText('1 December 2026: 5 paddles');
    await expect(cards.nth(1).getByTestId('club-batch-invoice')).toHaveText('Invoice PMP-INV-0042: A$216.00');
    await expect(cards.nth(0)).toContainText('Expected back by');
    await expect(cards.nth(0)).toContainText('7 January 2027 (20 business days)');
    await expect(cards.nth(1)).toContainText('Received by post');
    await expect(cards.nth(1)).toContainText('A$216.00 to pay, due before the batch comes back');
    const link = cards.nth(1).getByRole('link', { name: 'View, print or pay by card' });
    await expect(link).toHaveAttribute('href', `/club/invoice?n=PMP-INV-0042#${TOKEN}`);
    await expect(cards.nth(2)).toContainText('Returned');
    await expect(cards.nth(2)).toContainText('14 November 2026');
    // Text from the service is text: it never becomes markup.
    await expect(cards.nth(2)).toContainText('<img src=x onerror=alert(1)>');
    await expect(page.locator('[data-testid="club-batches"] img')).toHaveCount(0);
    await expect(page.getByTestId('club-ask')).toBeHidden();
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations).toEqual([]);
    expect(violations).toEqual([]);
  });

  test('without card payment the invoice link doesn’t offer it', async ({ page }) => {
    await page.route('**/api/clubs/page', (route) => route.fulfill({ json: { ...view, canPayByCard: false } }));
    await page.goto(`/club#${TOKEN}`);
    await expect(page.getByTestId('club-batch').nth(1).getByRole('link', { name: 'View or print' })).toBeVisible();
  });

  test('a new link in the same tab replaces what was on screen, whichever way round', async ({ page }) => {
    const OTHER = 'U'.repeat(43);
    await page.route('**/api/clubs/page', async (route) => {
      const { token } = route.request().postDataJSON() as { token: string };
      if (token === TOKEN) await route.fulfill({ json: view });
      else if (token === OTHER) await route.fulfill({ json: { active: false, test: true } });
      else await route.fulfill({ status: 404, json: { error: 'invalid_link' } });
    });
    await page.goto(`/club#${TOKEN}`);
    await expect(page.getByTestId('club-view')).toBeVisible();
    await page.evaluate(() => (location.hash = 'V'.repeat(43)));
    await expect(page.getByTestId('club-invalid')).toBeVisible();
    await expect(page.getByTestId('club-view')).toBeHidden();
    await page.evaluate((t) => (location.hash = t), OTHER);
    await expect(page.getByTestId('club-inactive')).toBeVisible();
    await expect(page.getByTestId('club-ask')).toBeHidden();
    await page.evaluate((t) => (location.hash = t), TOKEN);
    await expect(page.getByTestId('club-view')).toBeVisible();
    await expect(page.getByTestId('club-inactive')).toBeHidden();
    await expect(page.locator('h1:visible')).toHaveCount(1);
  });

  test('a passing problem isn’t called an invalid link', async ({ page }) => {
    await page.route('**/api/clubs/page', (route) => route.fulfill({ status: 502, json: {} }));
    await page.goto(`/club#${TOKEN}`);
    await expect(page.getByTestId('club-error')).toBeVisible();
    await expect(page.getByTestId('club-invalid')).toBeHidden();
  });

  test('a club with no batches yet, in production: no test notice', async ({ page }) => {
    await page.route('**/api/clubs/page', (route) => route.fulfill({ json: { ...view, test: false, batches: [] } }));
    await page.goto(`/club#${TOKEN}`);
    await expect(page.getByTestId('club-summary')).toHaveText(/^No batches yet/);
    await expect(page.getByTestId('club-test')).toBeHidden();
  });

  test('a club that is no longer Active sees "this link is no longer active"', async ({ page }) => {
    await page.route('**/api/clubs/page', (route) => route.fulfill({ json: { active: false, test: true } }));
    await page.goto(`/club#${TOKEN}`);
    await expect(page.getByTestId('club-inactive')).toContainText('This link is no longer active');
    await expect(page.getByTestId('club-view')).toBeHidden();
    await expect(page.getByTestId('club-ask')).toBeHidden();
  });

  test('a refused or malformed link says so and offers "Email me my club link"; a malformed one asks the service nothing', async ({ page }) => {
    let asked = 0;
    await page.route('**/api/clubs/page', async (route) => {
      asked++;
      await route.fulfill({ status: 404, json: { error: 'invalid_link' } });
    });
    await page.goto(`/club#${TOKEN}`);
    await expect(page.getByTestId('club-invalid')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Email me my club link' })).toBeVisible();
    expect(asked).toBe(1);
    await page.goto('/club#short');
    await page.reload();
    await expect(page.getByTestId('club-invalid')).toBeVisible();
    expect(asked).toBe(1);
  });

  test('without a link: "Email me my club link" checks the address, posts only the email, and shows the same answer; no CSP or accessibility violations', async ({ page }) => {
    let body: unknown;
    await page.route('**/api/clubs/link', async (route) => {
      body = route.request().postDataJSON();
      await route.fulfill({ status: 202, json: { message: 'If that address belongs to one of our clubs, we’ve emailed the club’s link to its contacts.' } });
    });
    const violations: string[] = [];
    page.on('console', (m) => /Content.Security.Policy/i.test(m.text()) && violations.push(m.text()));
    await page.goto('/club');
    await expect(page.getByTestId('club-ask')).toBeVisible();
    await expect(page.getByTestId('club-invalid')).toBeHidden();
    await page.getByRole('button', { name: 'Email me my club link' }).click();
    await expect(page.getByText('Enter a valid email address.')).toBeVisible();
    await page.getByLabel('Email').fill('jo@example.com');
    await page.getByRole('button', { name: 'Email me my club link' }).click();
    await expect(page.getByTestId('club-link-status')).toHaveText('If that address belongs to one of our clubs, we’ve emailed the club’s link to its contacts.');
    expect(body).toEqual({ email: 'jo@example.com' });
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations).toEqual([]);
    expect(violations).toEqual([]);
  });
});
