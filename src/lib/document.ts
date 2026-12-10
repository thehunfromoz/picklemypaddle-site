/**
 * Receipts and credit notes (SCRUM-84). The integrations service issues each one as a frozen
 * snapshot: every word and amount on the printable page comes from it, never from this code, so
 * what the customer prints is exactly what was issued.
 *
 * The page is /order/document?n=PMP-INV-0001#<status token>: the number isn't secret, the token
 * stays in the fragment (never in a log or a Referer) and is sent in a POST body, as on the
 * status page.
 */

export const DOCUMENT_NUMBER_RE = /^PMP-(INV|CN)-\d{4,}$/;
export const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export interface DocumentLine {
  description: string;
  quantity: number;
  unitCents: number;
  amountCents: number;
}

export interface DocumentSnapshot {
  v: 1;
  number: string;
  kind: 'receipt' | 'invoice' | 'credit_note';
  heading: 'Invoice' | 'Tax invoice' | 'Credit note' | 'Adjustment note';
  issuedOn: string;
  /** gst_exclusive: club invoices once GST-registered (SCRUM-85): GST added on top as its own line. */
  treatment: 'not_registered' | 'gst_inclusive' | 'gst_exclusive';
  test: boolean;
  seller: { name: string; abn: string; email: string; website: string };
  buyer: { name: string; abn?: string; address?: string };
  reference: string;
  refersTo?: { number: string; issuedOn: string };
  /** SCRUM-116 UAT: a later adjustment note's earlier notes on the same invoice, and the total credited with it. */
  earlierNotes?: { number: string; issuedOn: string; totalCents: number }[];
  totalCreditedCents?: number;
  lines: DocumentLine[];
  /** GST-exclusive documents: the lines' sum before GST. */
  subtotalCents?: number;
  totalCents: number;
  gstCents: number;
  gstLine: string;
  /** Club invoices (SCRUM-85): when it's due, and the PayID it asks clubs to pay to. */
  dueOn?: string;
  payId?: string;
  notes: string[];
}

export interface DocumentView {
  snapshot: DocumentSnapshot;
  sha256: string;
  paid: { on: string; method: string } | null;
}

/**
 * SCRUM-85: a club invoice also says what's been paid towards it. Payment is in full (6 Nov 2026), so
 * there is a balance line only once money was paid back (SCRUM-101) or part of the invoice was
 * written off by an adjustment note (SCRUM-116).
 */
export interface ClubInvoiceView extends DocumentView {
  balanceCents?: number;
  payments?: { method: string; amountCents: number; paidOn: string }[];
  refunds?: { method: string; amountCents: number; refundedOn: string }[];
  adjustments?: { number: string; issuedOn: string; totalCents: number }[];
  canPayByCard?: boolean;
}

/** What has happened to the invoice since it was issued, one line each, and what is owing now. */
export function clubPaymentLines(v: ClubInvoiceView): { payments: string[]; refunds: string[]; adjustments: string[]; balance: string | null } {
  const refunds = (v.refunds ?? []).map((r) => `${documentMoney(r.amountCents)} paid back by ${r.method} on ${calendarDate(r.refundedOn)}`);
  const adjustments = (v.adjustments ?? []).map((a) => `${a.number} of ${calendarDate(a.issuedOn)}: invoice reduced by ${documentMoney(a.totalCents)}`);
  const owing = v.balanceCents ?? 0;
  const balance = !refunds.length && !adjustments.length && owing >= 0
    ? null
    : owing > 0 ? `Still to pay: ${documentMoney(owing)}` : owing < 0 ? `Paid over the invoice: ${documentMoney(-owing)}, which we’ll refund` : 'Nothing more to pay.';
  return { payments: (v.payments ?? []).map((p) => `${documentMoney(p.amountCents)} by ${p.method} on ${calendarDate(p.paidOn)}`), refunds, adjustments, balance };
}

/**
 * SCRUM-116 UAT: on a later adjustment note, the earlier notes on the same invoice (each with its number,
 * for a link) and the total credited. Null when the note lists none (a first note, or one issued before).
 */
export function earlierNotes(s: DocumentSnapshot): { heading: string; notes: { number: string; text: string }[]; total: string } | null {
  if (s.kind !== 'credit_note' || !s.earlierNotes?.length) return null;
  return {
    heading: `Earlier ${s.heading.toLowerCase()}s on this invoice`,
    notes: s.earlierNotes.map((n) => ({ number: n.number, text: ` of ${calendarDate(n.issuedOn)}: ${documentMoney(n.totalCents)}` })),
    total: `Total credited on this invoice: ${documentMoney(s.totalCreditedCents ?? s.totalCents)}`,
  };
}

/** The printable page of one of an order's documents. */
export function documentUrl(number: string, token: string): string {
  return `/order/document?n=${encodeURIComponent(number)}#${token}`;
}

/** SCRUM-85: a club invoice's printable page (linked from its email). */
export function clubDocumentUrl(number: string, token: string): string {
  return `/club/invoice?n=${encodeURIComponent(number)}#${token}`;
}

/** SCRUM-85: a club batch's reference (PMPB-…) rather than an order's (PMP-…). */
export const isBatchReference = (reference: string) => reference.startsWith('PMPB-');

/** The rows above the total: the subtotal and GST of a GST-exclusive document, else none. */
export function subtotalRows(s: DocumentSnapshot): [string, string][] {
  if (s.subtotalCents === undefined) return [];
  return [['Subtotal (excluding GST)', documentMoney(s.subtotalCents)], ['GST (10%)', documentMoney(s.gstCents)]];
}

/** The details under the heading: number, date, what it's for, due date, and what it adjusts. */
export function documentMeta(s: DocumentSnapshot): [string, string][] {
  return [
    ['Number', s.number],
    ['Date of issue', calendarDate(s.issuedOn)],
    [isBatchReference(s.reference) ? 'Club batch' : 'Order', s.reference],
    ...(s.dueOn ? [['Due by', calendarDate(s.dueOn)] as [string, string]] : []),
    ...(s.refersTo ? [['For', `${s.refersTo.number} of ${calendarDate(s.refersTo.issuedOn)}`] as [string, string]] : []),
  ];
}

/** The number and token from the page's own address, or null if either is malformed. */
export function documentParams(search: string, hash: string): { number: string; token: string } | null {
  const number = new URLSearchParams(search).get('n') ?? '';
  const token = hash.replace(/^#/, '');
  return DOCUMENT_NUMBER_RE.test(number) && TOKEN_RE.test(token) ? { number, token } : null;
}

/** −A$60.00 / A$18.00: always two decimals, as on paper. */
export function documentMoney(cents: number): string {
  return `${cents < 0 ? '−' : ''}A$${(Math.abs(cents) / 100).toFixed(2)}`;
}

/** "3 November 2026" from YYYY-MM-DD (a calendar date: no time zone shifts it). */
export function calendarDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** "Invoice: paid" once paid (SCRUM-84 AC3); credit notes keep their heading. */
export function displayHeading(v: DocumentView): string {
  const h = v.snapshot.heading;
  return v.paid && (h === 'Invoice' || h === 'Tax invoice') ? `${h}: paid` : h;
}

/** The line under the totals: when and how it was paid, or refunded. */
export function paidLine(v: DocumentView): string | null {
  if (!v.paid) return null;
  if (v.snapshot.kind === 'credit_note') return `Refunded to the card on ${calendarDate(v.paid.on)}.`;
  // SCRUM-116: written off in part or in full by an adjustment note (the service's documents.ts has the same rule).
  if (v.paid.method.includes('adjustment note')) return `Settled in full by ${v.paid.method} on ${calendarDate(v.paid.on)}.`;
  return `Paid in full by ${v.paid.method} on ${calendarDate(v.paid.on)}.`;
}

/** Notes that only tell an unpaid invoice how and when to pay (club invoices, SCRUM-102; the service's documents.ts has the same rule). */
const PAYMENT_NOTE = /^(Payment is due |How to pay: |Payment is in full )/;
export const THANK_YOU_NOTE = 'Thank you for your business.';

/**
 * SCRUM-111: the notes as shown. Once an invoice is paid in full, its "how and when to pay" notes are
 * left out and a thank-you shown instead. The stored snapshot is never changed.
 */
export function shownNotes(v: DocumentView): string[] {
  if (!v.paid || v.snapshot.kind !== 'invoice') return v.snapshot.notes; // receipts and credit notes as issued
  return [...v.snapshot.notes.filter((n) => !PAYMENT_NOTE.test(n)), THANK_YOU_NOTE];
}
