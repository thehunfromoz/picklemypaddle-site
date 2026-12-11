/**
 * TERMS OF SERVICE: draft by Claude. Not legal advice: have it reviewed
 * before launch. Lines marked [To confirm: …] need decisions.
 *
 * GST (SCRUM-87): never typed here. The price paragraph ends with the GST
 * sentence ({ gstNote: true }), the integrations service's own wording, which
 * switches on the GST date by itself (components/GstNote.astro).
 *
 * Payment (SCRUM-82, 83, 84): Pay now on the private order page; one reminder
 * on day 14 and the lapse on day 30 (integrations PAYMENT_REMINDER_DAYS and
 * UNPAID_LAPSE_DAYS, compared by tests/unit/pricing-parity.test.ts); refunds
 * by us, to the card, with a credit note.
 */
import type { LegalParagraph } from '../lib/legal';
import { siteData } from './siteData';

const { pricing } = siteData;

/** Days after acceptance: the one payment reminder, and the lapse (the same numbers as the service). */
export const PAYMENT_REMINDER_DAYS = 14;
export const UNPAID_LAPSE_DAYS = 30;
const contactEmail = siteData.contact.email;

export const termsOfService = {
  lastUpdated: '11 December 2026',

  sections: [
    {
      heading: 'About these terms',
      content: [
        `These terms apply when you use picklemypaddle.com or send us a paddle to re-grit. They are between you and PickleMyPaddle, ${siteData.business.description}. ${siteData.business.abnNote}`,
        'By submitting an order you agree to them. Nothing in these terms limits your rights under the Australian Consumer Law.',
      ],
    },
    {
      heading: 'Ordering and assessment',
      content: [
        `Submitting the order form is a request, not a contract. We review your photos and email you within ${pricing.replyTime} to accept the paddle, ask questions, or explain why we cannot re-grit it. The contract starts when you pay. You can cancel at any time before you pay, at no cost.`,
        "Your photos are a record of the paddle's condition before re-gritting. Please make sure they clearly show the whole face on each side.",
      ],
    },
    {
      heading: 'Price and payment',
      content: [
        {
          text: `Re-gritting costs A$${pricing.regritPerPaddle} per paddle, covering ${pricing.covers}, plus return postage, which we work out for your order when we accept it. Prices are in Australian dollars.`,
          gstNote: true,
        },
        'A discount code applies to the re-grit only, never to return postage. Your order page shows the total to pay, with any discount, before you pay.',
        'Once we accept your paddle, we email you a link to your private order page. Pay there with Pay now, by card: Stripe takes the payment on its own secure pages, and we never see your card number. Please pay before you post your paddle to us.',
        `If an accepted order is still unpaid ${PAYMENT_REMINDER_DAYS} days after we accept it, we send you one reminder. If it is still unpaid ${UNPAID_LAPSE_DAYS} days after we accept it, the order lapses: it is closed, you owe nothing, and any discount code you used can be used again. To go ahead after that, place a new order.`,
      ],
    },
    {
      heading: 'Turnaround',
      content: [
        `We usually post your paddle back within ${pricing.turnaroundDays} business days of it reaching us. Sometimes it takes longer, for example around holidays or at busy times: the email that accepts your paddle tells you how many business days to expect. Business days are Monday to Friday, excluding NSW public holidays. This is an estimate, not a guarantee, and it does not include postage time each way.`,
        'We are not responsible for delays caused by carriers or other events outside our control. Nothing here limits your rights under the Australian Consumer Law.',
      ],
    },
    {
      heading: 'Sending and returning paddles',
      content: [
        'You pay to post your paddle to us, and it is your responsibility until it reaches us. Please pack it so it cannot be damaged, and use a tracked service.',
        'We post your paddle back to the address you give us using [To confirm: return postage service, for example a tracked parcel]. The cost is the return postage added to your payment.',
        '[To confirm: what you will do if a paddle is lost or damaged while in our care or in the post back to you, for example refund the re-grit fee and the reasonable replacement cost up to a stated amount]',
      ],
    },
    {
      heading: 'Our work and your paddle',
      content: [
        "Re-gritting renews the surface texture of the paddle face. It adds some weight and can change a paddle's balance and feel, and results vary by paddle. We assess your paddle from photos, so we cannot promise in advance that it will suit re-gritting.",
        'The new grit layer is black and not see-through, so any logo or artwork on the paddle faces will be hidden by the re-grit. We cannot restore or match it, and you confirm you understand this when you order.',
        'Re-gritted paddles are not allowed in sanctioned tournaments. Our service is for social, club and practice play, and it is your responsibility to check the equipment rules of any event you enter.',
        "Re-gritting may affect your paddle's manufacturer warranty. Please check with the manufacturer before you send it.",
        'If we find a problem with your paddle after you pay that means we cannot safely re-grit it, we will contact you, refund the re-grit fee in full and post the paddle back to you using the return postage you paid.',
      ],
    },
    {
      heading: 'Cancellations, refunds and problems',
      content: [
        'If you change your mind after paying but before we start work on your paddle, email us and we will refund your payment in full and post your paddle back to you if we already have it.',
        'Once we have re-gritted a paddle the work cannot be undone, so we cannot refund a change of mind after that point.',
        'Refunds are made by us, to the card you paid with. We email you a credit note for each refund. A refund usually reaches your account within 5 to 10 business days, depending on your bank.',
        `If you are unhappy with the result, email ${contactEmail} within 14 days of receiving your paddle, with photos. We will look at it promptly and, where our work was not up to standard, re-do it or refund the re-grit fee.`,
        'These terms do not limit your rights under the Australian Consumer Law, including your right to a remedy where a service is not provided with due care and skill.',
      ],
    },
    {
      heading: 'Clubs',
      content: [
        'Clubs using our batch pickup service do so under a separate written club agreement, which applies alongside these terms.',
      ],
    },
    {
      heading: 'Governing law',
      content: ['These terms are governed by the laws of New South Wales, Australia.'],
    },
    {
      heading: 'Changes to these terms',
      content: [
        'We may update these terms. The date at the top shows when they last changed, and the version in force when you order is the one that applies to that order.',
      ],
    },
  ] satisfies readonly { heading: string; content: readonly LegalParagraph[] }[],
} as const;
