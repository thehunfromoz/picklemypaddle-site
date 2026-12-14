import { test, expect } from '@playwright/test';

for (const path of ['/privacy', '/terms']) {
  test(`${path} shows a last updated date`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('main')).toContainText(/Last updated: \d{1,2} [A-Z][a-z]+ \d{4}/);
  });
}

test.describe('Privacy policy', () => {
  test('covers collection, sharing, retention, rights and EU/UK visitors', async ({ page }) => {
    await page.goto('/privacy');
    for (const heading of [
      'What we collect',
      'Who we share it with',
      'How long we keep it',
      'Your choices and rights',
      'If you are in the EU or UK',
    ]) {
      await expect(page.getByRole('heading', { name: heading, level: 2 })).toBeVisible();
    }
  });

  test('names the services that receive data, and says analytics are self-hosted with no cookies', async ({ page }) => {
    await page.goto('/privacy');
    const main = page.locator('main');
    await expect(main).toContainText('HubSpot');
    await expect(main).toContainText('Stripe');
    await expect(main).toContainText('analytics that run on our own server');
    await expect(main).toContainText('They use no cookies');
    // Self-hosted tools that receive nothing from third parties aren't named (decided 27 Oct 2026).
    await expect(main).not.toContainText('Umami');
  });

  test('says how to see or delete your information and where to complain', async ({ page }) => {
    await page.goto('/privacy');
    const main = page.locator('main');
    await expect(main).toContainText('ask us to delete it');
    await expect(main).toContainText('Office of the Australian Information Commissioner');
  });

  // SCRUM-114: the "Email me my club link" request log, and how long it is kept.
  test('mentions the club link request log and its 14 days', async ({ page }) => {
    await page.goto('/privacy');
    const main = page.locator('main');
    await expect(main).toContainText('“Email me my club link”): the email address typed, when, which club it matched (if any) and what happened to the request');
    await expect(main).toContainText("Requests for a club's private link: we delete them after 14 days.");
  });

  // SCRUM-96: what clubs tell us about pickups and posted boxes.
  test('mentions the pickups and boxes a club tells us about', async ({ page }) => {
    await page.goto('/privacy');
    await expect(page.locator('main')).toContainText('the pickups and boxes the club tells us about on its private page (the days and times that suit, how many paddles, tracking numbers and any note)');
  });

  test('says what Stripe receives, and that receipts and credit notes are kept as issued (SCRUM-87)', async ({ page }) => {
    await page.goto('/privacy');
    const main = page.locator('main');
    await expect(main).toContainText('We give Stripe your email address, the order reference, the amount and what you are paying for');
    await expect(main).toContainText('When a club pays an invoice by card, the same applies');
    await expect(main).toContainText('including the United States and India');
    await expect(main).toContainText('Receipts, invoices and credit notes we issue are tax records too');
    await expect(main).toContainText('a simple ledger of money in and out for our accountant');
    await expect(main).toContainText('Last updated: 14 December 2026');
  });
});

test.describe('Terms', () => {
  test('covers ordering, price, turnaround, transit, refunds and the tournament clause', async ({ page }) => {
    await page.goto('/terms');
    for (const heading of [
      'Ordering and assessment',
      'Price and payment',
      'Turnaround',
      'Sending and returning paddles',
      'Cancellations, refunds and problems',
    ]) {
      await expect(page.getByRole('heading', { name: heading, level: 2 })).toBeVisible();
    }
    await expect(page.locator('main')).toContainText('not allowed in sanctioned tournaments');
  });

  test('says the black grit hides logos and artwork (SCRUM-104)', async ({ page }) => {
    await page.goto('/terms');
    await expect(page.locator('main')).toContainText('black and not see-through');
    await expect(page.locator('main')).toContainText('logo or artwork on the paddle faces will be hidden');
  });

  test('states A$60 plus return postage, payment after assessment and the GST sentence', async ({ page }) => {
    await page.goto('/terms');
    const main = page.locator('main');
    await expect(main).toContainText('A$60 per paddle');
    await expect(main).toContainText('plus return postage');
    await expect(main).toContainText('Once we accept your paddle, we email you a link to your private order page. Pay there with Pay now');
    await expect(main).toContainText('Please pay before you post your paddle to us.');
    // SCRUM-87: the service's GST sentence, in the price paragraph, through the shared component.
    const gst = page.getByTestId('gst-note');
    await expect(gst).toHaveCount(1);
    await expect(gst).toHaveText('No GST is charged: we aren’t registered for GST.');
    await expect(page.locator('p', { has: gst })).toContainText('Prices are in Australian dollars.');
    await expect(main).toContainText('usually post your paddle back within 10 business days');
    await expect(main).toContainText('the email that accepts your paddle tells you how many business days to expect'); // SCRUM-105
  });

  test('says how a payment reminder, a lapse and a refund work (SCRUM-87)', async ({ page }) => {
    await page.goto('/terms');
    const main = page.locator('main');
    await expect(main).toContainText('still unpaid 14 days after we accept it, we send you one reminder');
    await expect(main).toContainText('still unpaid 30 days after we accept it, the order lapses');
    await expect(main).toContainText('Refunds are made by us, to the card you paid with. We email you a credit note for each refund.');
    await expect(main).toContainText('A discount code applies to the re-grit only, never to return postage.');
    await expect(main).not.toContainText('payment link');
  });
});
