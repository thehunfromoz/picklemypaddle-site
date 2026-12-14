/**
 * The privacy policy and the terms (SCRUM-87: payments paperwork). Each check names the promise it
 * keeps; the rule behind it lives in the integrations service, and the wording is Attila's to
 * approve on staging.
 */
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import LegalPage from '../../src/components/LegalPage.astro';
import { siteData } from '../../src/data/siteData';
import { privacyEmail, privacyPolicy } from '../../src/data/privacy';
import { PAYMENT_REMINDER_DAYS, termsOfService, UNPAID_LAPSE_DAYS } from '../../src/data/terms';
import { paragraphText, type LegalParagraph } from '../../src/lib/legal';
import { GST_NOTE } from '../../src/lib/pricing';

type Doc = { lastUpdated: string; sections: readonly { heading: string; content: readonly LegalParagraph[] }[] };
const text = (doc: Doc) => doc.sections.flatMap((s) => s.content.map(paragraphText)).join(' ');
const section = (doc: Doc, heading: string) => {
  const s = doc.sections.find((x) => x.heading === heading);
  if (!s) throw new Error(`no section "${heading}"`);
  return s.content.map(paragraphText).join(' ');
};
const dayOf = (d: string) => new Date(`${d} UTC`).getTime();

describe('legal pages: addresses and price', () => {
  it('take the price and contact address from siteData', () => {
    expect(text(termsOfService)).toContain(`A$${siteData.pricing.regritPerPaddle} per paddle`);
    expect(text(termsOfService)).toContain(siteData.contact.email);
    expect(text(termsOfService)).not.toContain('info@picklemypaddle.com');
    // Privacy questions go to info@ only (decided 30 Oct 2026).
    expect(text(privacyPolicy)).toContain(privacyEmail);
    expect(text(privacyPolicy)).not.toContain(siteData.contact.email);
  });

  it('were both updated for SCRUM-87 (11 Dec 2026 or later)', () => {
    for (const doc of [privacyPolicy, termsOfService]) {
      expect(Number.isNaN(dayOf(doc.lastUpdated))).toBe(false);
      expect(dayOf(doc.lastUpdated)).toBeGreaterThanOrEqual(dayOf('11 December 2026'));
    }
  });
});

describe('privacy policy: payments (SCRUM-87 AC1)', () => {
  const collect = section(privacyPolicy, 'What we collect');
  const share = section(privacyPolicy, 'Who we share it with');
  const keep = section(privacyPolicy, 'How long we keep it');
  const rights = section(privacyPolicy, 'Your choices and rights');

  it('says what Stripe receives from us, that card details go only to Stripe, and that we create no Stripe customer', () => {
    expect(collect).toContain('you type your card details on Stripe’s own secure pages, so they go to Stripe and never to us');
    expect(collect).toContain('We give Stripe your email address, the order reference, the amount and what you are paying for (the re-grit, return postage and any discount code)');
    expect(collect).toContain('never your card number');
    expect(collect).toContain('We never set up a customer account for you at Stripe');
  });

  it('covers a club paying an invoice by card', () => {
    expect(collect).toContain('When a club pays an invoice by card, the same applies: Stripe receives the club’s billing email address, the invoice number and the amount.');
  });

  it('says where Stripe handles data, as Stripe’s own policy states it (20 Nov 2026)', () => {
    expect(share).toContain('Stripe may handle data in Australia and other countries, including the United States and India.');
    expect(share).toContain('keeps its own record of each payment');
  });

  it('keeps receipts, invoices and credit notes 5 years as issued, and erasure leaves them as issued', () => {
    expect(keep).toContain('Receipts, invoices and credit notes we issue are tax records too: we keep each one exactly as it was issued for those 5 years.');
    // Documents are frozen snapshots (integrations src/documents/documents.ts): an order's buyer is a name only;
    // a club invoice's buyer is the club with its billing contact and address.
    expect(keep).toContain('A receipt or credit note for your order shows your name, never your address or email address.');
    expect(keep).toContain('A club’s invoice shows the club’s name and its billing contact and address.');
    expect(rights).toContain('The receipts and credit notes we issued you stay exactly as they were issued until then.');
  });

  it('says what the ledger holds and that erasure leaves it (SCRUM-86)', () => {
    expect(keep).toContain('a simple ledger of money in and out for our accountant');
    expect(keep).toContain('the order reference (for a club, the club’s name)');
    expect(keep).toContain('It holds no personal names, addresses, email addresses or paddle details');
    expect(keep).toContain('it stays as it is if you ask us to delete your information');
    expect(dayOf(privacyPolicy.lastUpdated)).toBeGreaterThanOrEqual(dayOf('14 December 2026'));
  });
});

describe('terms: payment (SCRUM-87 AC2)', () => {
  const ordering = section(termsOfService, 'Ordering and assessment');
  const price = section(termsOfService, 'Price and payment');
  const refunds = section(termsOfService, 'Cancellations, refunds and problems');

  it('pay with Pay now on the private order page, never through a link we send', () => {
    expect(price).toContain('we email you a link to your private order page. Pay there with Pay now, by card');
    expect(price).toContain('we never see your card number');
    expect(text(termsOfService)).not.toMatch(/payment link/i);
    expect(ordering).toContain('The contract starts when you pay.');
  });

  it('one reminder on day 14 and the lapse on day 30, with the code released', () => {
    expect([PAYMENT_REMINDER_DAYS, UNPAID_LAPSE_DAYS]).toEqual([14, 30]);
    expect(price).toContain('still unpaid 14 days after we accept it, we send you one reminder');
    expect(price).toContain('still unpaid 30 days after we accept it, the order lapses: it is closed, you owe nothing, and any discount code you used can be used again');
  });

  it('refunds: made by us, to the card, with a credit note, 5 to 10 business days', () => {
    expect(refunds).toContain('Refunds are made by us, to the card you paid with. We email you a credit note for each refund. A refund usually reaches your account within 5 to 10 business days');
  });

  it('a discount code never covers return postage', () => {
    expect(price).toContain('A discount code applies to the re-grit only, never to return postage.');
  });

  it('never types the GST sentence: the price paragraph ends with the shared one', () => {
    expect(text(termsOfService)).not.toMatch(/GST/);
    const gstParagraphs = termsOfService.sections.flatMap((s) => s.content.filter((p) => typeof p !== 'string' && p.gstNote === true));
    expect(gstParagraphs).toHaveLength(1);
    expect(paragraphText(gstParagraphs[0]!)).toContain(`A$${siteData.pricing.regritPerPaddle} per paddle`);
    expect(readFileSync(new URL('../../src/data/terms.ts', import.meta.url), 'utf8')).not.toMatch(/registered for GST|include GST/);
  });

  it('renders the GST sentence after the price, switching on the GST date', async () => {
    const html = await (await AstroContainer.create()).renderToString(LegalPage, { props: termsOfService });
    expect(html).toMatch(/Prices are in Australian dollars\.\s*<span[^>]*data-testid="gst-note"[^>]*>No GST is charged: we aren’t registered for GST\.<\/span>/);
    expect(GST_NOTE.notRegistered).toBe('No GST is charged: we aren’t registered for GST.');
  });
});
