import { test, expect } from '@playwright/test';

// Security headers come from Caddy, so these run only against a real server
// (BASE_URL set: the Docker image in CI, or staging).
test.skip(!process.env.BASE_URL, 'headers are served by Caddy, not astro preview');

test('security headers are set', async ({ request }) => {
  const res = await request.get('/');
  const h = res.headers();
  expect(h['content-security-policy']).toContain("default-src 'self'");
  expect(h['content-security-policy']).toContain("script-src 'self'");
  expect(h['content-security-policy']).not.toContain('unsafe-inline');
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(h['permissions-policy']).toContain('camera=()');
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['server']).toBeUndefined();
});

test('pages raise no Content-Security-Policy violations', async ({ page }) => {
  const violations: string[] = [];
  page.on('console', (m) => /Content.Security.Policy/i.test(m.text()) && violations.push(m.text()));
  for (const path of ['/', '/faq', '/clubs', '/blog', '/help', '/help/your-order']) await page.goto(path);
  expect(violations).toEqual([]);
});

test('health check responds', async ({ request }) => {
  const res = await request.get('/healthz');
  expect(res.status()).toBe(200);
});

test('version.txt names the live commit', async ({ request }) => {
  const res = await request.get('/version.txt');
  expect(res.status()).toBe(200);
  expect((await res.text()).trim()).toMatch(/^([0-9a-f]{40}|dev)$/);
});

test('/env.css is cacheable on the live site', async ({ request }) => {
  // Every page links it and a stylesheet in <head> blocks rendering, so it must not be re-fetched on
  // every page view (SCRUM-39). The staging gateway serves its own copy.
  test.skip(process.env.EXPECT_STAGING === '1', 'the staging gateway serves its own /env.css');
  const res = await request.get('/env.css');
  expect(res.status()).toBe(200);
  const cc = res.headers()['cache-control'] ?? '';
  expect(cc).toMatch(/max-age=\d{3,}/);
  expect(cc).not.toContain('no-store');
});

test('the public Clubs page is not caught by the club page’s private headers (SCRUM-95)', async ({ request }) => {
  const h = (await request.get('/clubs/')).headers();
  expect(h['cache-control'] ?? '').not.toContain('no-store');
  expect(h['referrer-policy'] ?? '').not.toBe('no-referrer');
});

test('the private order pages are never cached and send no Referer (SCRUM-70, SCRUM-82)', async ({ request }) => {
  for (const path of ['/order/status', '/order/paid', '/order/document', '/club/invoice', '/club/agreement', '/club/paid', '/club', '/club/']) {
    const h = (await request.get(path)).headers();
    expect(h['cache-control'], path).toBe('no-store');
    expect(h['referrer-policy'], path).toBe('no-referrer');
    // The staging gateway adds its own "noindex, nofollow" to every page, so match, don't equal.
    expect(h['x-robots-tag'], path).toContain('noindex');
  }
});
