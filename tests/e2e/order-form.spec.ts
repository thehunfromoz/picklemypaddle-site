import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { WCAG, fillOrder, jpegSize, mockOrderApi, parseMultipart, pngFile, TOKEN } from './helpers/orders';

// The order form wired to the integrations service (SCRUM-65 to 68, SCRUM-40). The service is
// mocked here, so these run anywhere: astro preview, the image in CI and staging. The real
// end-to-end order is order-smoke.spec.ts (staging only).

// SCRUM-76: a phone camera writes 5712 × 4284 pixels and an orientation tag. The photo that leaves the browser must be
// upright (the tag applied, then dropped) and fit 2560 px: a portrait one 1920 × 2560, a landscape one 2560 × 1920.
// A white block sits at the raw image's top-left: on the portrait photo as held it is the top-right corner.
test.describe('Camera photos leave the browser upright (SCRUM-76)', () => {
  // Decoding two 24-megapixel originals can be slow on a CI runner: the default 30 s would cut the 60 s waits short.
  test.slow();
  const sendPhoto = async (page: import('@playwright/test').Page, file: string) => {
    let front: Buffer | undefined;
    await mockOrderApi(page, {
      submit: async (route) => {
        const req = route.request();
        front = parseMultipart(req.postDataBuffer()!, req.headers()['content-type'] ?? '').find((p) => p.name === 'paddles[0][front]')!.data;
        await route.fulfill({ status: 201, json: { reference: 'PMP-ABCDE', statusToken: TOKEN, test: true } });
      },
    });
    await page.goto('/#order');
    await fillOrder(page, { photo: { name: 'camera.jpg', mimeType: 'image/jpeg', buffer: readFileSync(join(process.cwd(), 'tests/e2e/fixtures', file)) } as never });
    await page.getByRole('button', { name: 'Submit for review' }).click();
    await expect(page.getByTestId('order-done')).toBeVisible({ timeout: 60_000 });
    return front!;
  };
  /** The mean brightness (0 to 255) of a 100 px square of the JPEG, read back in the browser. */
  const brightness = (page: import('@playwright/test').Page, jpeg: Buffer, left: number, top: number) =>
    page.evaluate(
      async ({ b64, left, top }) => {
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }), { imageOrientation: 'none' });
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 100;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(bitmap, left, top, 100, 100, 0, 0, 100, 100);
        const px = ctx.getImageData(0, 0, 100, 100).data;
        let sum = 0;
        for (let i = 0; i < px.length; i += 4) sum += (px[i]! + px[i + 1]! + px[i + 2]!) / 3;
        return sum / (px.length / 4);
      },
      { b64: jpeg.toString('base64'), left, top },
    );

  test('a portrait iPhone original (orientation 6) is sent upright at 1920 × 2560, with no EXIF left', async ({ page }) => {
    const photo = await sendPhoto(page, 'camera-portrait-exif6.jpg');
    expect(jpegSize(photo)).toEqual({ width: 1920, height: 2560 });
    expect(photo.includes(Buffer.from('Exif'))).toBe(false);
    // The white block moved from the raw top-left to the top-right; the top-left is plain blue.
    expect(await brightness(page, photo, 1920 - 150, 20)).toBeGreaterThan(230);
    expect(await brightness(page, photo, 20, 20)).toBeLessThan(150);
  });

  test('a landscape original (no rotation) is sent at 2560 × 1920 with the block still top-left', async ({ page }) => {
    const photo = await sendPhoto(page, 'camera-landscape-exif1.jpg');
    expect(jpegSize(photo)).toEqual({ width: 2560, height: 1920 });
    expect(photo.includes(Buffer.from('Exif'))).toBe(false);
    expect(await brightness(page, photo, 20, 20)).toBeGreaterThan(230);
    expect(await brightness(page, photo, 2560 - 150, 20)).toBeLessThan(150);
  });
});

// SCRUM-132: a photo under 1200 px on its long edge, or a HEIC, gets a hint under it. A hint only: the order still goes.
test.describe('Photo size hint (SCRUM-132)', () => {
  test('a small photo shows its size under it, the order still submits, and a bigger photo clears it', async ({ page }) => {
    let sent = false;
    await mockOrderApi(page, { submit: async (route) => ((sent = true), route.fulfill({ status: 201, json: { reference: 'PMP-ABCDE', statusToken: TOKEN, test: true } })) });
    await page.goto('/#order');
    const note = page.getByTestId('photo-note');
    await expect(note).toHaveText('Send each photo full size, at least 1,200 pixels on the long side. On a computer, export it from Photos as a JPEG at Full Size; HEIC files can’t be uploaded.');
    // The live region is there (not hidden) before anything is chosen, so a new hint is announced.
    await expect(page.locator('#paddles-0-front-hint')).toHaveAttribute('role', 'status');
    await expect(page.locator('#paddles-0-front-hint')).not.toHaveAttribute('hidden', /.*/);
    await expect(page.locator('#paddles-0-front-hint')).toBeEmpty();
    for (const side of ['front', 'back']) {
      await expect(page.locator(`#paddles-0-${side}`)).toHaveAttribute('aria-describedby', `photo-note paddles-0-${side}-hint paddles-0-${side}-error`);
    }
    await fillOrder(page, { photo: pngFile('small.png', 640, 480) });
    const front = page.locator('#paddles-0-front-hint');
    await expect(front).toHaveText(/^This photo is small \(640 × 480 pixels\), so we may not see the paddle’s face clearly\./);
    await expect(front).toHaveAttribute('role', 'status');
    await expect(page.locator('#paddles-0-back-hint')).toBeVisible();
    // A hint, never an error.
    await expect(page.locator('#paddles-0-front')).not.toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#paddles-0-front-error')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Submit for review' })).toBeEnabled();
    expect((await new AxeBuilder({ page }).include('#order').withTags(WCAG).analyze()).violations).toEqual([]);

    // A big enough photo clears the hint; the other side keeps its own.
    await page.setInputFiles('#paddles-0-front', pngFile('big.png', 1600, 1200));
    await expect(front).toBeHidden();
    await expect(page.locator('#paddles-0-back-hint')).toBeVisible();

    await page.getByRole('button', { name: 'Submit for review' }).click();
    await expect(page.getByTestId('order-done')).toBeVisible();
    expect(sent).toBe(true);
  });

  test('a HEIC shows how to export a JPEG, and the form still refuses it at submit as before', async ({ page }) => {
    await mockOrderApi(page);
    await page.goto('/#order');
    await fillOrder(page);
    await page.setInputFiles('#paddles-0-front', { name: 'IMG_0001.HEIC', mimeType: 'image/heic', buffer: Buffer.from('not really a heic') });
    await expect(page.locator('#paddles-0-front-hint')).toContainText('This is a HEIC photo, which we can’t take. On a Mac, open it in Photos and choose File → Export → Export 1 Photo');
    await page.getByRole('button', { name: 'Submit for review' }).click();
    await expect(page.locator('#paddles-0-front-error')).toHaveText('The front photo must be a JPEG, PNG or WebP image.');
  });

  test('a second paddle has its own hints and still one note; clearing a photo clears its hint', async ({ page }) => {
    await mockOrderApi(page);
    await page.goto('/#order');
    await page.getByRole('button', { name: '+ Add another paddle' }).click();
    await expect(page.getByTestId('photo-note')).toHaveCount(1);
    await expect(page.locator('#paddles-1-back')).toHaveAttribute('aria-describedby', 'photo-note paddles-1-back-hint paddles-1-back-error');
    await page.setInputFiles('#paddles-1-back', pngFile('small.png', 800, 600));
    await expect(page.locator('#paddles-1-back-hint')).toContainText('(800 × 600 pixels)');
    await expect(page.locator('#paddles-0-back-hint')).toBeEmpty();
    await page.setInputFiles('#paddles-1-back', []);
    await expect(page.locator('#paddles-1-back-hint')).toBeEmpty();
    // A HEIC's advice goes when a good JPEG replaces it.
    await page.setInputFiles('#paddles-1-front', { name: 'IMG_0002.heic', mimeType: 'image/heic', buffer: Buffer.from('x') });
    await expect(page.locator('#paddles-1-front-hint')).toContainText('HEIC');
    await page.setInputFiles('#paddles-1-front', pngFile('ok.png', 1600, 1200));
    await expect(page.locator('#paddles-1-front-hint')).toBeEmpty();
  });

  test('a photo the browser can’t read gets no hint', async ({ page }) => {
    await mockOrderApi(page);
    await page.goto('/#order');
    await page.setInputFiles('#paddles-0-front', { name: 'odd.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not an image') });
    await page.setInputFiles('#paddles-0-back', pngFile('ok.png', 1200, 900));
    await expect(page.locator('#paddles-0-back-hint')).toBeHidden();
    await page.waitForTimeout(300);
    await expect(page.locator('#paddles-0-front-hint')).toBeHidden();
  });
});

test.describe('Order form → /api/orders', () => {
  test('sends to /api/orders, shrinks photos to a 2560 px JPEG first, then shows the reference, TEST wording and status link', async ({ page }) => {
    let sent: { url: string; parts: ReturnType<typeof parseMultipart> } | undefined;
    await mockOrderApi(page, {
      submit: async (route) => {
        const req = route.request();
        sent = { url: req.url(), parts: parseMultipart(req.postDataBuffer()!, req.headers()['content-type'] ?? '') };
        await route.fulfill({ status: 201, json: { reference: 'PMP-ABCDE', statusToken: TOKEN, test: true } });
      },
    });
    await page.goto('/#order');
    // A 4000 × 3000 photo, as from a phone camera.
    await fillOrder(page, { photo: pngFile('big.png', 4000, 3000) });
    await page.getByRole('button', { name: 'Submit for review' }).click();

    // Decoding and shrinking a 12-megapixel photo twice can take a while on a slow CI runner.
    await expect(page.getByTestId('order-done')).toBeVisible({ timeout: 30_000 });
    expect(new URL(sent!.url).pathname).toBe('/api/orders');
    const field = (name: string) => sent!.parts.find((p) => p.name === name);
    for (const side of ['front', 'back']) {
      const photo = field(`paddles[0][${side}]`)!;
      expect(photo.type).toBe('image/jpeg');
      expect(photo.filename).toMatch(/\.jpg$/);
      const size = jpegSize(photo.data);
      expect(Math.max(size!.width, size!.height)).toBe(2560);
      expect(photo.data.length).toBeLessThan(10 * 1024 * 1024);
    }
    expect(field('formToken')!.data.toString()).toMatch(/^\d+\./);
    expect(field('idempotencyKey')!.data.toString()).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
    expect(field('website')!.data.toString()).toBe('');
    expect(field('consent')!.data.toString()).toBe('yes');
    expect(field('artworkAck')!.data.toString()).toBe('yes'); // SCRUM-104

    await expect(page.getByTestId('done-reference')).toHaveText('PMP-ABCDE');
    await expect(page.getByTestId('done-test')).toBeVisible();
    await expect(page.getByTestId('done-status-link')).toHaveAttribute('href', `/order/status#${TOKEN}`);
    await expect(page.locator('#order-form')).toBeHidden();
  });

  test('a production order (no test flag) has no TEST wording', async ({ page }) => {
    await mockOrderApi(page, {
      submit: (route) => route.fulfill({ status: 201, json: { reference: 'PMP-FGHJK', statusToken: TOKEN } }),
    });
    await page.goto('/#order');
    await fillOrder(page);
    await page.getByRole('button', { name: 'Submit for review' }).click();
    await expect(page.getByTestId('done-reference')).toHaveText('PMP-FGHJK');
    await expect(page.getByTestId('done-test')).toBeHidden();
  });

  test('a failed submit keeps every input and offers email', async ({ page }) => {
    await mockOrderApi(page, { submit: (route) => route.fulfill({ status: 500, json: { error: 'internal error' } }) });
    await page.goto('/#order');
    await fillOrder(page);
    await page.getByRole('button', { name: 'Submit for review' }).click();
    await expect(page.locator('#form-status')).toContainText('couldn’t send your order');
    await expect(page.locator('#form-status a[href="mailto:sales@picklemypaddle.com"]')).toBeVisible();
    await expect(page.locator('#name')).toHaveValue('Test Player');
    await expect(page.locator('#paddles-0-brand')).toHaveValue('Selkirk');
    expect(await page.locator('#paddles-0-front').evaluate((i: HTMLInputElement) => i.files?.length)).toBe(1);
    await expect(page.getByRole('button', { name: 'Submit for review' })).toBeEnabled();
  });

  test('shows the server’s field errors on the right fields', async ({ page }) => {
    await mockOrderApi(page, {
      submit: (route) => route.fulfill({ status: 400, json: { errors: { 'paddles.0.front': 'We couldn\'t read the front photo. Please take or choose another one.' } } }),
    });
    await page.goto('/#order');
    await fillOrder(page);
    await page.getByRole('button', { name: 'Submit for review' }).click();
    await expect(page.locator('#paddles-0-front-error')).toHaveText(/couldn't read the front photo/);
    await expect(page.locator('#paddles-0-front')).toHaveAttribute('aria-invalid', 'true');
  });

  test('shows the rate-limit message (429)', async ({ page }) => {
    const message = 'We’ve received a lot of requests from you recently. Please try again later, or email sales@picklemypaddle.com.';
    await mockOrderApi(page, {
      submit: (route) => route.fulfill({ status: 429, headers: { 'Retry-After': '1200' }, json: { error: 'rate_limited', message, retryAfter: 1200 } }),
    });
    await page.goto('/#order');
    await fillOrder(page);
    await page.getByRole('button', { name: 'Submit for review' }).click();
    await expect(page.locator('#form-status')).toHaveText(message);
    await expect(page.locator('#name')).toHaveValue('Test Player');
  });

  test('ordering closed (the service answers 503): the "opens soon" notice and an email fallback', async ({ page }) => {
    let posted = false;
    await mockOrderApi(page, { open: false, submit: async (route) => { posted = true; await route.abort(); } });
    await page.goto('/');
    await expect(page.getByTestId('ordering-closed')).toBeHidden();
    await page.locator('#name').focus();
    await expect(page.getByTestId('ordering-closed')).toBeVisible();
    await fillOrder(page);
    await page.getByRole('button', { name: 'Submit for review' }).click();
    await expect(page.locator('#form-status')).toContainText('opens soon');
    expect(posted).toBe(false);
  });

  test('"Send another order" brings back an empty form', async ({ page }) => {
    await mockOrderApi(page);
    await page.goto('/#order');
    await fillOrder(page);
    await page.getByRole('button', { name: 'Submit for review' }).click();
    await page.getByRole('button', { name: 'Send another order' }).click();
    await expect(page.locator('#order-form')).toBeVisible();
    await expect(page.locator('#name')).toHaveValue('');
    await expect(page.locator('fieldset.paddle')).toHaveCount(1);
  });
});

test.describe('Order form abuse protection (SCRUM-67)', () => {
  test('the honeypot is neither visible nor reachable by keyboard', async ({ page }) => {
    await page.goto('/#order');
    const hp = page.locator('#website');
    await expect(hp).toHaveAttribute('tabindex', '-1');
    await expect(page.getByTestId('honeypot')).toHaveAttribute('aria-hidden', 'true');
    const box = await hp.boundingBox();
    expect(box === null || box.x + box.width < 0).toBe(true);
    await page.locator('#name').focus();
    const visited: string[] = [];
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press('Tab');
      visited.push(await page.evaluate(() => document.activeElement?.id ?? ''));
    }
    expect(visited).not.toContain('website');
  });

  test('the form passes axe, honeypot included', async ({ page }) => {
    await page.goto('/#order');
    const results = await new AxeBuilder({ page }).withTags(WCAG).include('#order').analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
});

test.describe('Brand and model suggestions (SCRUM-40)', () => {
  test('typing "Sel" offers Selkirk; Enter picks it; the model list narrows to Selkirk', async ({ page }) => {
    await page.goto('/#order');
    const brand = page.locator('#paddles-0-brand');
    await brand.pressSequentially('Sel');
    const brandList = page.locator('#paddles-0-brand-listbox');
    await expect(brandList).toBeVisible();
    await expect(brand).toHaveAttribute('aria-expanded', 'true');
    await expect(brandList.getByRole('option', { name: 'Selkirk' })).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await expect(brand).toHaveAttribute('aria-activedescendant', 'paddles-0-brand-listbox-0');
    await page.keyboard.press('Enter');
    await expect(brand).toHaveValue('Selkirk');
    await expect(brandList).toBeHidden();
    await expect(page.locator('#form-status')).not.toContainText('Please fix'); // Enter picked, didn't submit

    const model = page.locator('#paddles-0-model');
    await model.focus();
    await page.keyboard.press('ArrowDown');
    const modelList = page.locator('#paddles-0-model-listbox');
    await expect(modelList.getByRole('option', { name: 'Vanguard Power Air' })).toBeVisible();
    await expect(modelList.getByRole('option', { name: /Perseus/ })).toHaveCount(0);
    await modelList.getByRole('option', { name: 'Vanguard Power Air' }).click();
    await expect(model).toHaveValue('Vanguard Power Air');
  });

  test('free text is kept for paddles not on the list', async ({ page }) => {
    await page.goto('/#order');
    const brand = page.locator('#paddles-0-brand');
    await brand.pressSequentially('Homemade Paddle Co');
    await expect(page.locator('#paddles-0-brand-listbox')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(brand).toHaveValue('Homemade Paddle Co');
  });

  test('Escape closes the suggestions; passes axe while they are open', async ({ page }) => {
    await page.goto('/#order');
    const brand = page.locator('#paddles-0-brand');
    await brand.pressSequentially('jo');
    await expect(page.locator('#paddles-0-brand-listbox')).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(WCAG).include('#order').analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(page.locator('#paddles-0-brand-listbox')).toBeHidden();
    await expect(brand).toHaveValue('jo');
  });

  test('a second paddle gets its own suggestions', async ({ page }) => {
    await page.goto('/#order');
    await page.getByRole('button', { name: '+ Add another paddle' }).click();
    const second = page.locator('fieldset.paddle').nth(1).locator('input[name$="[brand]"]');
    await second.pressSequentially('crb');
    await expect(page.locator('fieldset.paddle').nth(1).getByRole('option', { name: 'CRBN' })).toBeVisible();
  });
});
