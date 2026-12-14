/**
 * PRIVACY POLICY: draft by Claude, written for the Australian Privacy
 * Principles, with the GDPR / UK GDPR points an EU or UK visitor needs.
 * Not legal advice: have it reviewed before launch. Lines marked
 * [To confirm: …] need decisions.
 *
 * Keep it true to what the system does. Retention and erasure match the
 * integrations service's rules (SCRUM-75, src/orders/retention.ts and
 * erasure.ts); change both together. Payments (SCRUM-87): we never create a
 * Stripe customer (integrations tests/payments-paperwork.test.ts), and receipts,
 * invoices and credit notes are frozen as issued (SCRUM-84). The ledger
 * (SCRUM-86) holds no personal names and survives erasure (integrations src/ledger/).
 */
import { siteData } from './siteData';

/**
 * Privacy questions go to info@ (decided 30 Oct 2026), not the sales@ address the rest of the
 * site uses: info@ is where Attila handles dialogue with customers.
 */
export const privacyEmail = 'info@picklemypaddle.com';
const contactEmail = privacyEmail;

export const privacyPolicy = {
  lastUpdated: '14 December 2026',

  sections: [
    {
      heading: 'Who we are',
      content: [
        `PickleMyPaddle ("we", "us"), ${siteData.business.description}, provides pickleball paddle re-gritting. ${siteData.business.abnNote}`,
        `You can contact us about privacy at ${contactEmail}.`,
      ],
    },
    {
      heading: 'What we collect',
      content: [
        'When you place an order: your name, email address, return postal address, an optional phone number, details of each paddle, and photos of the front and back of each paddle. Please keep people out of your photos. When a photo arrives we keep only a smaller copy, with any location and camera details removed.',
        'When you email us or book a chat: your name, email address and anything you tell us.',
        'When you pay: you type your card details on Stripe’s own secure pages, so they go to Stripe and never to us. We give Stripe your email address, the order reference, the amount and what you are paying for (the re-grit, return postage and any discount code). Stripe tells us that you have paid, the amount and its fee, but never your card number. We never set up a customer account for you at Stripe.',
        "When a club asks to talk to us (the “Talk to us about your club” form): the club's name and suburb, your name, email address and optional phone number, roughly how many members play, and anything you tell us. Please don't send us members' names or contact details.",
        "When a club uses our service, the club keeps its members' details. We record only the club's contact details, the paddles in each batch, and the pickups and boxes the club tells us about on its private page (the days and times that suit, how many paddles, tracking numbers and any note). Please don't put members' names or contact details in a note.",
        'When a club pays an invoice by card, the same applies: Stripe receives the club’s billing email address, the invoice number and the amount.',
        "When someone asks for a club's private link (“Email me my club link”): the email address typed, when, which club it matched (if any) and what happened to the request, so we can spot misuse. We keep at most the latest 20 requests a day.",
        'When you visit the site: we use privacy-friendly analytics that run on our own server. They use no cookies, do not follow you across other sites, and record only aggregate information such as the pages viewed, the site that referred you, your browser and device type, and roughly where you are (country, state and city), which is worked out from your internet address. Your internet address itself is not kept. Because they set no cookies, there is no cookie banner.',
      ],
    },
    {
      heading: 'How we use it',
      content: [
        "To assess whether your paddle can be re-gritted, contact you about your order, take payment, return your paddle, keep a record of the paddle's condition when we received it, and meet our tax and record-keeping obligations.",
        'When we post your paddle back, our email asks whether you would like to leave a short review on your order page. If you haven’t left one about 10 days later, we send one reminder, and never another. Leaving one is up to you. We only publish a review with your permission, shown with your first name and suburb, and you can ask us to remove it at any time by emailing us.',
        'We do not sell your information, and we do not send marketing emails unless you ask us to.',
      ],
    },
    {
      heading: 'Who we share it with',
      content: [
        'We use a few service providers to run the business. They handle your information on our behalf and only for that purpose.',
        'HubSpot keeps our customer records. Our HubSpot account stores data in Australia.',
        'Stripe processes card payments and keeps its own record of each payment, as the law requires it to. Stripe may handle data in Australia and other countries, including the United States and India.',
        'Our website and order system run on a server we rent from OVH in Australia. Orders and paddle photos are stored there.',
        'We use Cloudflare, Gmail and Resend to receive and send email. They may store messages outside Australia.',
        'Our postal carrier receives your name and return address so it can deliver your paddle.',
        'Our analytics run on our own server, so no third party receives them.',
        'Some of these providers store or access information outside Australia. Before sending information overseas we take reasonable steps to make sure the provider handles it consistently with the Australian Privacy Principles. We may also share information where the law requires it.',
      ],
    },
    {
      heading: 'How long we keep it',
      content: [
        'Paddle photos: we delete them 12 months after your order is completed.',
        'Orders that do not go ahead (we could not re-grit the paddle, you withdrew it, or we did not hear back): we delete the whole order 12 months after that.',
        'Orders you paid for: we keep the record for 5 years after the order is completed, because tax law requires us to keep business records for that long, then delete it.',
        'Receipts, invoices and credit notes we issue are tax records too: we keep each one exactly as it was issued for those 5 years. A receipt or credit note for your order shows your name, never your address or email address. A club’s invoice shows the club’s name and its billing contact and address.',
        'We also keep a simple ledger of money in and out for our accountant. For each payment or refund it records the date, the amount, how it was paid, and the order reference (for a club, the club’s name). It holds no personal names, addresses, email addresses or paddle details, so it stays as it is if you ask us to delete your information. We keep it for at least 5 years.',
        'A club that asked to talk to us but did not go ahead: we delete its details 12 months after we last dealt with it.',
        "Requests for a club's private link: we delete them after 14 days.",
        'Our system deletes these automatically each day. Deleted information can remain in our backups for up to 30 days before the backups themselves are deleted.',
        'You can ask us to delete your information sooner (see below), unless we must keep it by law.',
      ],
    },
    {
      heading: 'Keeping it secure',
      content: [
        'Our website uses encrypted connections, we limit who can access customer records, and we use reputable providers with strong security practices.',
        "Your order's status page is reached through a private link that is hard to guess. Anyone who has the link can see the order's status, so please do not share it.",
        'If a data breach is likely to cause you serious harm, we will tell you and, where required, the Office of the Australian Information Commissioner.',
      ],
    },
    {
      heading: 'Your choices and rights',
      content: [
        `You can ask to see the information we hold about you, ask us to correct it, or ask us to delete it (unless we must keep it by law). Email ${contactEmail} and we will respond within 30 days.`,
        'If you ask us to delete your information, we delete orders you did not pay for entirely. For orders you paid for in the last 5 years, tax law requires us to keep a minimal record: the order reference, your name, the dates and the amount. Everything else, including your photos, contact details, address and paddle details, is deleted straight away, and the remaining record is deleted when its 5 years are up. The receipts and credit notes we issued you stay exactly as they were issued until then. Your order’s private status link stops working.',
        'If you are not satisfied with how we handle a privacy concern, you can contact the Office of the Australian Information Commissioner at oaic.gov.au.',
      ],
    },
    {
      heading: 'If you are in the EU or UK',
      content: [
        'If you are in the European Economic Area or the United Kingdom, the GDPR or UK GDPR also applies to the personal data you give us.',
        'We use your data to carry out your order (contract), to meet legal obligations such as tax records, and for our legitimate interests in running a small business, such as keeping the site working and preventing fraud. If we ever rely on your consent, you can withdraw it at any time.',
        `You can ask us to access, correct, delete or restrict the use of your data, to object to how we use it, and to receive a copy in a portable format. Email ${contactEmail}.`,
        'Your data is handled in Australia and by providers in other countries, including the United States. Where data leaves the EEA or UK, we rely on safeguards such as the standard contractual clauses our providers offer.',
        "You can also complain to your local data protection authority, such as the Information Commissioner's Office in the UK.",
      ],
    },
    {
      heading: 'Changes to this policy',
      content: ['We may update this policy. The date at the top shows when it last changed.'],
    },
  ],
} as const;
