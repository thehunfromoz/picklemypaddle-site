import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { TOKEN, WCAG } from './helpers/orders';

// SCRUM-95: the club's private page, /club#<token>. The service is mocked; the real link, its emails
// and the card payment through Stripe are Attila's staging walk-through.

const view = {
  active: true, test: true, canPayByCard: true, club: { name: 'Inner West Pickleball Club' },
  batches: [
    { reference: 'PMPB-4K7QX', method: 'pickup', status: 'collected', statusLabel: 'Collected', collectedOn: '2026-12-07', paddleCount: 3, unchangedCount: 0, returnedOn: null, turnaroundDays: 20, expectedBackBy: '2027-01-07', invoice: null },
    { reference: 'PMPB-9ABCD', method: 'post', status: 'invoiced', statusLabel: 'Invoiced', collectedOn: '2026-12-01', paddleCount: 5, unchangedCount: 1, returnedOn: null, turnaroundDays: 10, expectedBackBy: '2026-12-15', invoice: { number: 'PMP-INV-0042', totalCents: 21600, balanceCents: 21600, adjustments: [{ number: 'PMP-CN-0007', totalCents: 2000 }] } },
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
    // SCRUM-116: the adjustment note opens with the club's own link.
    const adj = cards.nth(1).getByTestId('club-batch-adjustment').getByRole('link');
    await expect(adj).toHaveText('Adjustment note PMP-CN-0007: reduced by A$20.00');
    await expect(adj).toHaveAttribute('href', /\/club\/invoice\?n=PMP-CN-0007#[A-Za-z0-9_-]{43}$/);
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
    let guideAsked = 0;
    await page.route('**/api/clubs/guide', (route) => {
      guideAsked++;
      return route.fulfill({ json: { active: true, pages: [] } });
    });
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
    // a link that isn't valid never asks for the guide, and shows none
    expect(guideAsked).toBe(0);
    await expect(page.getByTestId('club-guide')).toBeHidden();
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

// SCRUM-96: pickups and "I've posted a box" on the club's page. The service is mocked.
const pickups = {
  canRequest: true, blockText: null, postOnly: false, earliest: '2026-12-11', latest: '2027-02-02', minPaddles: 5, maxDays: 5,
  windows: [{ value: 'morning', label: 'Morning' }, { value: 'afternoon', label: 'Afternoon' }, { value: 'evening', label: 'Evening' }],
  requests: [
    { reference: 'PMPR-AAAAA', status: 'accepted', statusLabel: 'Confirmed', paddleEstimate: 12, preferredDays: ['2026-12-12'], windows: ['Morning'], note: null, requestedOn: '2026-12-08', pickupOn: '2026-12-12', pickupWindow: '9:00 to 10:30', turnaroundDays: 10, reason: null, batchReference: null },
    { reference: 'PMPR-BBBBB', status: 'rejected', statusLabel: 'Not possible', paddleEstimate: 6, preferredDays: ['2026-12-14'], windows: ['Evening'], note: null, requestedOn: '2026-12-07', pickupOn: null, pickupWindow: null, turnaroundDays: null, reason: '<b>Away</b> that week.', batchReference: null },
  ],
};
const posting = { canPost: true, blockText: null, earliest: '2026-11-24', latest: '2026-12-08' };

test.describe('Club page: pickups and posted boxes (SCRUM-96)', () => {
  test('shows upcoming pickups and past requests, and sends a pickup request with the token; no CSP or accessibility violations', async ({ page }) => {
    let sent: Record<string, unknown> | undefined;
    let loads = 0;
    await page.route('**/api/clubs/page', (route) => {
      loads++;
      return route.fulfill({ json: { ...view, pickups, posting } });
    });
    await page.route('**/api/clubs/pickup', async (route) => {
      sent = route.request().postDataJSON() as Record<string, unknown>;
      if (sent.paddles === '3') return route.fulfill({ status: 400, json: { errors: { paddles: 'A pickup is for at least 5 paddles. For fewer, please email us, or post them to us.' } } });
      return route.fulfill({ status: 201, json: { reference: 'PMPR-CCCCC' } });
    });
    const violations: string[] = [];
    page.on('console', (m) => /Content.Security.Policy/i.test(m.text()) && violations.push(m.text()));
    await page.goto(`/club#${TOKEN}`);
    await expect(page.getByTestId('club-pickups')).toBeVisible();
    await expect(page.getByTestId('pickups-upcoming').getByTestId('club-pickup')).toHaveCount(1);
    await expect(page.getByTestId('pickups-upcoming')).toContainText('12 December 2026, 9:00 to 10:30');
    await expect(page.getByTestId('pickups-others')).toContainText('Not possible');
    await expect(page.getByTestId('pickups-others')).toContainText('Our note: <b>Away</b> that week.');
    await expect(page.locator('[data-testid="pickups-others"] b')).toHaveCount(0);
    await expect(page.getByLabel('Day 1')).toHaveAttribute('min', '2026-12-11');

    const form = page.getByTestId('pickup-form');
    await form.getByLabel('Roughly how many paddles').fill('3');
    await form.getByLabel('Day 1').fill('2026-12-11');
    await form.getByLabel('Day 2 (optional)').fill('2026-12-14');
    await form.getByLabel('Morning').check();
    await form.getByLabel('Evening').check();
    await form.getByRole('button', { name: 'Ask for a pickup' }).click();
    await expect(form.getByText('A pickup is for at least 5 paddles.', { exact: false })).toBeVisible();
    await expect(form.getByLabel('Roughly how many paddles')).toHaveAttribute('aria-invalid', 'true');
    await form.getByLabel('Roughly how many paddles').fill('12');
    await form.getByLabel('Anything we should know (optional)').fill('Courts 3 and 4');
    await form.getByRole('button', { name: 'Ask for a pickup' }).click();
    await expect(page.getByTestId('pickup-status')).toHaveText('Thanks: pickup PMPR-CCCCC is with us. We’ll email you a day and time.');
    expect(sent).toEqual({ token: TOKEN, paddles: '12', days: ['2026-12-11', '2026-12-14'], windows: ['morning', 'evening'], note: 'Courts 3 and 4' });
    expect(loads).toBe(2); // the page was loaded again to show the new request
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations).toEqual([]);
    expect(violations).toEqual([]);
  });

  test('a club that can’t ask sees why, and no form; a refusal from the service is shown as its message', async ({ page }) => {
    const blocked = { ...pickups, canRequest: false, postOnly: true, blockText: 'Pickups are for clubs in our local pickup and drop-off area. Please post your paddles to us instead; if you’re just outside the area, email us and we’ll see what we can do.', requests: [] };
    await page.route('**/api/clubs/page', (route) => route.fulfill({ json: { ...view, pickups: blocked, posting } }));
    await page.goto(`/club#${TOKEN}`);
    await expect(page.getByTestId('pickups-block')).toContainText('just outside the area');
    await expect(page.getByTestId('pickup-form')).toBeHidden();
    await expect(page.getByTestId('posted-form')).toBeVisible();
  });

  test('"I’ve posted a box": the day defaults to today, the box is sent with the token, and an older service shows neither section', async ({ page }) => {
    let sent: Record<string, unknown> | undefined;
    await page.route('**/api/clubs/page', (route) => route.fulfill({ json: { ...view, pickups: null, posting } }));
    await page.route('**/api/clubs/posted', async (route) => {
      sent = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({ status: 201, json: { reference: 'PMPB-ZZZZZ' } });
    });
    await page.goto(`/club#${TOKEN}`);
    await expect(page.getByTestId('club-pickups')).toBeHidden();
    const form = page.getByTestId('posted-form');
    await expect(form.getByLabel('Day you posted it')).toHaveValue('2026-12-08');
    await form.getByLabel('Paddles in the box').fill('9');
    await form.getByLabel('Tracking number (optional)').fill('33ABC123456');
    await form.getByRole('button', { name: 'I’ve posted a box' }).click();
    await expect(page.getByTestId('posted-status')).toHaveText('Thanks: we’ll look out for batch PMPB-ZZZZZ and email you when it arrives.');
    expect(sent).toEqual({ token: TOKEN, paddles: '9', postedOn: '2026-12-08', tracking: '33ABC123456', note: '' });

    await page.route('**/api/clubs/page', (route) => route.fulfill({ json: view }));
    await page.reload();
    await expect(page.getByTestId('club-view')).toBeVisible();
    await expect(page.getByTestId('club-pickups')).toBeHidden();
    await expect(page.getByTestId('club-posting')).toBeHidden();
  });

  test('the request that fills the limit: the thanks stays in view though the form is hidden; a failed reload keeps the page', async ({ page }) => {
    let loads = 0;
    await page.route('**/api/clubs/page', (route) => {
      loads++;
      if (loads === 1) return route.fulfill({ json: { ...view, pickups, posting } });
      if (loads === 2) return route.fulfill({ json: { ...view, pickups: { ...pickups, canRequest: false, blockText: 'You already have 3 pickups waiting or confirmed.' }, posting } });
      return route.fulfill({ status: 502, json: {} });
    });
    await page.route('**/api/clubs/pickup', (route) => route.fulfill({ status: 201, json: { reference: 'PMPR-CCCCC' } }));
    await page.route('**/api/clubs/posted', (route) => route.fulfill({ status: 201, json: { reference: 'PMPB-ZZZZZ' } }));
    await page.goto(`/club#${TOKEN}`);
    const form = page.getByTestId('pickup-form');
    await form.getByLabel('Roughly how many paddles').fill('12');
    await form.getByLabel('Day 1').fill('2026-12-11');
    await form.getByLabel('Morning').check();
    await form.getByRole('button', { name: 'Ask for a pickup' }).click();
    await expect(page.getByTestId('pickups-block')).toBeVisible();
    await expect(form).toBeHidden();
    await expect(page.getByTestId('pickup-status')).toBeVisible();
    await expect(page.getByTestId('pickup-status')).toHaveText('Thanks: pickup PMPR-CCCCC is with us. We’ll email you a day and time.');
    // The next reload fails (502): the page stays, with the thanks.
    await page.getByTestId('posted-form').getByLabel('Paddles in the box').fill('9');
    await page.getByRole('button', { name: 'I’ve posted a box' }).click();
    await expect(page.getByTestId('posted-status')).toHaveText('Thanks: we’ll look out for batch PMPB-ZZZZZ and email you when it arrives.');
    await expect(page.getByTestId('club-view')).toBeVisible();
    await expect(page.getByTestId('club-error')).toBeHidden();
  });

  test('another club’s link in the same tab: nothing typed, said or flagged for the first club stays', async ({ page }) => {
    const OTHER = 'U'.repeat(43);
    await page.route('**/api/clubs/page', (route) => route.fulfill({ json: { ...view, pickups, posting } }));
    await page.route('**/api/clubs/pickup', (route) => route.fulfill({ status: 400, json: { errors: { days: 'Choose 1 to 5 days that suit you.' } } }));
    await page.goto(`/club#${TOKEN}`);
    const form = page.getByTestId('pickup-form');
    await form.getByLabel('Roughly how many paddles').fill('12');
    await form.getByLabel('Anything we should know (optional)').fill('Club A’s courts');
    await page.getByTestId('posted-form').getByLabel('Tracking number (optional)').fill('AAA111');
    await form.getByRole('button', { name: 'Ask for a pickup' }).click();
    await expect(form.getByText('Choose 1 to 5 days that suit you.')).toBeVisible();
    await page.evaluate((t) => (location.hash = t), OTHER);
    await expect(page.getByTestId('pickup-status')).toHaveText('');
    await expect(form.getByLabel('Roughly how many paddles')).toHaveValue('');
    await expect(form.getByLabel('Anything we should know (optional)')).toHaveValue('');
    await expect(page.getByTestId('posted-form').getByLabel('Tracking number (optional)')).toHaveValue('');
    await expect(form.getByText('Choose 1 to 5 days that suit you.')).toBeHidden();
    await expect(form.locator('[aria-invalid="true"]')).toHaveCount(0);
  });
});

// SCRUM-136: the club guide on the page, from the service, behind the same private link.
const guide = {
  active: true,
  pages: [
    { slug: 'club-guide', title: 'Club guide', html: '<h1 id="g">Club guide</h1><p>Step one. Read <a href="#guide-club-one-page">the one page</a> or write to <a href="mailto:attila@picklemypaddle.com">us</a>.</p><table><thead><tr><th>Item</th><th>Amount</th></tr></thead><tbody><tr><td>Members pay</td><td>A$60</td></tr></tbody></table>' },
    { slug: 'club-one-page', title: 'One page', html: '<h1 id="o">One page</h1><p>Back to <a href="#guide-club-guide">the full guide</a>.</p>' },
  ],
};

test.describe('Club guide on the club page', () => {
  test('shows the guide, switches pages without leaving the link, prints only the one page; no CSP or accessibility violations', async ({ page }) => {
    let sent: unknown;
    const violations: string[] = [];
    page.on('console', (m) => /Content.Security.Policy/i.test(m.text()) && violations.push(m.text()));
    await page.route('**/api/clubs/page', (route) => route.fulfill({ json: view }));
    await page.route('**/api/clubs/guide', async (route) => {
      sent = route.request().postDataJSON();
      await route.fulfill({ json: guide });
    });
    await page.goto(`/club#${TOKEN}`);
    const body = page.getByTestId('guide-body');
    await expect(page.getByTestId('club-guide')).toBeVisible();
    expect(sent).toEqual({ token: TOKEN });
    await expect(body).toContainText('Step one.');
    await expect(body.getByRole('cell', { name: 'A$60' })).toBeVisible();
    await expect(body.getByRole('link', { name: 'us' })).toHaveAttribute('href', 'mailto:attila@picklemypaddle.com');
    // the guide's own headings sit under the page's and the section's
    await expect(body.getByRole('heading', { level: 3, name: 'Club guide' })).toBeVisible();
    // a link between the guide pages switches the page and leaves the address (the club's key) alone
    await body.getByRole('link', { name: 'the one page' }).click();
    await expect(body).toContainText('Back to');
    await expect(page.getByTestId('guide-tab-one-page')).toHaveAttribute('aria-pressed', 'true');
    expect(new URL(page.url()).hash).toBe(`#${TOKEN}`);
    await expect(page.getByTestId('club-name')).toHaveText('Inner West Pickleball Club');
    await page.getByTestId('guide-tab-full').click();
    await expect(body).toContainText('Step one.');
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations).toEqual([]);
    // Print: the one page, and nothing else on screen but it
    await page.evaluate(() => (window.print = () => document.documentElement.classList.add('print-called')));
    await page.getByTestId('guide-print').click();
    await expect(body).toContainText('Back to');
    // the club's key is off the address while printing, so it can't end up in the printed footer, and is back after
    await expect(page.locator('html')).toHaveClass(/print-called/);
    expect(new URL(page.url()).hash).toBe('');
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await expect.poll(() => new URL(page.url()).hash).toBe(`#${TOKEN}`);
    await page.getByTestId('guide-print').click();
    await page.emulateMedia({ media: 'print' });
    await expect(page.getByTestId('club-batches')).toBeHidden();
    await expect(page.getByTestId('guide-body')).toBeVisible();
    await expect(page.getByTestId('guide-print')).toBeHidden();
    expect(violations).toEqual([]);
  });

  test('anything but plain text, headings, lists, tables and safe links is stripped from the guide', async ({ page }) => {
    const evil = {
      active: true,
      pages: [
        { slug: 'club-guide', title: 'x', html: '<h1>Safe heading</h1><p onclick="window.__x=1" style="color:red">Words <img src=x onerror="window.__x=1"><script>window.__x=1</script> stay</p><a href="javascript:window.__x=1">bad link</a> <a href="/admin/docs/admin-handbook/clubs">admin link</a> <a href="https://example.com">outside</a><iframe src="https://example.com"></iframe><svg><circle/></svg><form><input name="a"></form>' },
        { slug: 'club-one-page', title: 'y', html: '<p>One page</p>' },
      ],
    };
    await page.route('**/api/clubs/page', (route) => route.fulfill({ json: view }));
    await page.route('**/api/clubs/guide', (route) => route.fulfill({ json: evil }));
    await page.goto(`/club#${TOKEN}`);
    const body = page.getByTestId('guide-body');
    await expect(body).toContainText('Safe heading');
    await expect(body).toContainText('Words');
    await expect(body).toContainText('stay');
    await expect(body).toContainText('bad link');
    await expect(body).toContainText('admin link');
    await expect(body.locator('img, script, iframe, svg, form, input, style')).toHaveCount(0);
    await expect(body.locator('a')).toHaveCount(0);
    await expect(body.locator('[onclick], [style], [onerror]')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __x?: number }).__x)).toBeUndefined();
  });

  test('a guide that fails, or is not what we expect, simply isn’t shown: the rest of the page works', async ({ page }) => {
    await page.route('**/api/clubs/page', (route) => route.fulfill({ json: view }));
    // a positive control first: the section really does show for a good answer, so "hidden" below means something
    await page.route('**/api/clubs/guide', (route) => route.fulfill({ json: guide }));
    await page.goto(`/club#${TOKEN}`);
    await expect(page.getByTestId('club-guide')).toBeVisible();
    for (const reply of [{ status: 404, json: { error: 'no_guide' } }, { status: 200, json: { active: true, pages: [] } }, { status: 200, json: { active: true, pages: [{ slug: 'club-guide', title: 'x', html: '<p>only one</p>' }] } }]) {
      await page.unroute('**/api/clubs/guide').catch(() => undefined);
      await page.route('**/api/clubs/guide', (route) => route.fulfill(reply));
      const answered = page.waitForResponse('**/api/clubs/guide');
      await page.reload();
      await answered; // the guide was asked for and answered; now it must stay hidden
      await expect(page.getByTestId('club-name')).toHaveText('Inner West Pickleball Club');
      await expect(page.getByTestId('club-guide')).toBeHidden();
    }
  });
});

