/**
 * SCRUM-87: price and payment wording come from the integrations service, never typed separately.
 * The site's GST sentences, price and payment days must equal the service's on integrations main
 * (src/pricing/terms.ts, src/orders/payment-reminder.ts, src/orders/auto.ts).
 *
 * CI always checks (it fails if GitHub can't be reached). Elsewhere the check is skipped when offline.
 */
import { describe, expect, it } from 'vitest';
import { siteData } from '../../src/data/siteData';
import { PAYMENT_REMINDER_DAYS, UNPAID_LAPSE_DAYS } from '../../src/data/terms';
import { GST_NOTE } from '../../src/lib/pricing';

const RAW = 'https://raw.githubusercontent.com/thehunfromoz/picklemypaddle-integrations/main/src';

async function upstream(path: string): Promise<string | null> {
  const url = `${RAW}/${path}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } catch (err) {
    if (process.env.CI) throw new Error(`couldn't fetch ${url}: ${(err as Error).message}`, { cause: err });
    console.warn(`pricing parity skipped (offline): ${(err as Error).message}`);
    return null;
  }
}

const capture = (source: string, re: RegExp, what: string): string => {
  const m = re.exec(source)?.[1];
  if (m === undefined) throw new Error(`couldn't find ${what} in integrations: update this test with the service`);
  return m;
};

describe('price and GST wording parity with the integrations service', () => {
  it('says the same GST sentences as GET /api/pricing (priceNote)', async () => {
    const src = await upstream('pricing/terms.ts');
    if (src === null) return;
    const fn = capture(src, /export function priceNote[^{]*\{([\s\S]*?)\n\}/, 'priceNote');
    expect(GST_NOTE.registered).toBe(capture(fn, /'gst_inclusive'\) return '([^']+)'/, 'the GST-inclusive note'));
    expect(GST_NOTE.notRegistered).toBe(capture(fn, /\n\s*return '([^']+)';\s*$/, 'the not-registered note'));
  });

  it('charges the same price per paddle as the newest price list', async () => {
    const src = await upstream('pricing/terms.ts');
    if (src === null) return;
    const all = [...src.matchAll(/\{ from: '(\d{4}-\d{2}-\d{2})', pricePerPaddleCents: (\d+)/g)];
    expect(all.length).toBeGreaterThan(0);
    const newest = all.sort((a, b) => b[1]!.localeCompare(a[1]!))[0]!;
    expect(siteData.pricing.regritPerPaddle * 100).toBe(Number(newest[2]));
  });

  it('names the same reminder and lapse days as the unpaid jobs', async () => {
    const reminder = await upstream('orders/payment-reminder.ts');
    const auto = await upstream('orders/auto.ts');
    if (reminder === null || auto === null) return;
    expect(PAYMENT_REMINDER_DAYS).toBe(Number(capture(reminder, /export const PAYMENT_REMINDER_DAYS = (\d+);/, 'PAYMENT_REMINDER_DAYS')));
    expect(UNPAID_LAPSE_DAYS).toBe(Number(capture(auto, /export const UNPAID_LAPSE_DAYS = (\d+);/, 'UNPAID_LAPSE_DAYS')));
  });
});
