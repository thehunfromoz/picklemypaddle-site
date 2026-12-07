/**
 * The club's private page, /club#<token> (SCRUM-95): what the service sends and how each batch reads.
 * Every word the page shows about a batch comes from here, so it can be unit tested; the page sets it
 * as text, never as HTML.
 */
import { calendarDate, clubDocumentUrl, documentMoney, TOKEN_RE } from './document';

export interface ClubPageBatch {
  reference: string;
  method: 'pickup' | 'post';
  status: 'collected' | 'invoiced' | 'paid' | 'returned' | 'cancelled';
  statusLabel: string;
  collectedOn: string;
  paddleCount: number;
  unchangedCount: number;
  returnedOn: string | null;
  turnaroundDays: number;
  expectedBackBy: string | null;
  invoice: { number: string; totalCents: number; balanceCents: number } | null;
}

export type ClubPageView =
  | { active: true; club: { name: string }; batches: ClubPageBatch[]; canPayByCard: boolean; test: boolean }
  | { active: false; test: boolean };

/** The token from the fragment, or null: a malformed one is never sent to the service. */
export function clubToken(hash: string): string | null {
  const t = hash.replace(/^#/, '');
  return TOKEN_RE.test(t) ? t : null;
}

const paddles = (n: number) => `${n} ${n === 1 ? 'paddle' : 'paddles'}`;

export interface BatchCard {
  heading: string;
  status: string;
  facts: [string, string][];
  invoice: { text: string; owing: string | null; href: string; linkText: string } | null;
}

/** One batch as the page shows it. "Pay" is offered only when the service takes cards. */
export function batchCard(b: ClubPageBatch, token: string, canPayByCard: boolean): BatchCard {
  const facts: [string, string][] = [
    [b.method === 'post' ? 'Received by post' : 'Picked up', `${calendarDate(b.collectedOn)}: ${paddles(b.paddleCount)}`],
  ];
  if (b.returnedOn) facts.push([b.method === 'post' ? 'Posted back' : 'Returned', calendarDate(b.returnedOn)]);
  else if (b.expectedBackBy) facts.push(['Expected back by', `${calendarDate(b.expectedBackBy)} (${b.turnaroundDays} business days)`]);
  if (b.unchangedCount > 0) facts.push(['Not re-gritted', `${paddles(b.unchangedCount)}, not charged`]);
  const inv = b.invoice;
  return {
    heading: `Batch ${b.reference}`,
    status: b.statusLabel,
    facts,
    invoice: inv
      ? {
          text: `Invoice ${inv.number}: ${documentMoney(inv.totalCents)}`,
          owing: inv.balanceCents > 0 ? `${documentMoney(inv.balanceCents)} to pay, due before the batch comes back` : null,
          href: clubDocumentUrl(inv.number, token),
          linkText: inv.balanceCents > 0 && canPayByCard ? 'View, print or pay by card' : 'View or print',
        }
      : null,
  };
}

/** The line under the club's name: what's open. */
export function clubSummary(v: Extract<ClubPageView, { active: true }>): string {
  if (v.batches.length === 0) return 'No batches yet. Once we’ve picked up or received your paddles, the batch shows here.';
  const open = v.batches.filter((b) => !b.returnedOn).length;
  const owing = v.batches.reduce((sum, b) => sum + (b.invoice?.balanceCents ?? 0), 0);
  const parts = [open === 0 ? 'Every batch is back with you.' : `${open} ${open === 1 ? 'batch is' : 'batches are'} with us.`];
  if (owing > 0) parts.push(`${documentMoney(owing)} to pay.`);
  return parts.join(' ');
}
