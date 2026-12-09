/**
 * SCRUM-121: the customer help pages are byte-identical copies of integrations docs/customer-guide/ on main,
 * and only customer-facing text ever lands here.
 *
 * CI always checks (it fails if GitHub can't be reached). Elsewhere the check is skipped when offline.
 * When the guide changes in integrations, copy its pages and images here in a site PR. HELP_PARITY_REF
 * names another integrations branch to compare with while that change is still in review.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const REF = process.env.HELP_PARITY_REF ?? 'main';
const UPSTREAM = `https://raw.githubusercontent.com/thehunfromoz/picklemypaddle-integrations/${REF}/docs/customer-guide`;
const HELP = new URL('../../src/content/help/', import.meta.url);
const pages = readdirSync(HELP).filter((f) => f.endsWith('.md'));
const images = readdirSync(new URL('images/', HELP));

async function upstream(file: string): Promise<Buffer | null> {
  try {
    const res = await fetch(`${UPSTREAM}/${file}`, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  } catch (err) {
    if (process.env.CI) throw new Error(`couldn't fetch ${UPSTREAM}/${file}: ${(err as Error).message}`, { cause: err });
    console.warn(`help parity check skipped (offline): ${(err as Error).message}`);
    return null;
  }
}

describe('customer help parity with integrations docs/customer-guide', () => {
  it('has the pages and pictures the guide refers to', () => {
    expect(pages).toContain('your-order.md');
    for (const m of readFileSync(new URL('your-order.md', HELP), 'utf8').matchAll(/\]\(images\/([^)]+)\)/g)) expect(images).toContain(m[1]);
  });

  it.each(pages)('%s is byte-identical to integrations main', async (page) => {
    const theirs = await upstream(page);
    if (!theirs) return;
    expect(readFileSync(new URL(page, HELP)).equals(theirs), `copy integrations docs/customer-guide/${page} to src/content/help/${page}`).toBe(true);
  });

  it.each(images)('picture %s is byte-identical to integrations main', async (image) => {
    const theirs = await upstream(`images/${image}`);
    if (!theirs) return;
    expect(readFileSync(new URL(`images/${image}`, HELP)).equals(theirs), `copy integrations docs/customer-guide/images/${image}`).toBe(true);
  });
});

describe('only customer text lands on the public site', () => {
  it('holds nothing but the customer guide’s pages: no admin handbook, no index with its pilot notes', () => {
    expect(pages).toEqual(['your-order.md']);
  });

  it.each(pages)('%s says nothing meant for the owner only', (page) => {
    const text = readFileSync(new URL(page, HELP), 'utf8');
    for (const word of ['Tailscale', 'HubSpot', 'internal note', 'Internal note', 'admin', 'Admin', 'SCRUM-', 'postage reason', 'ssh ']) {
      expect(text, `"${word}" in ${page}`).not.toContain(word);
    }
  });
});
