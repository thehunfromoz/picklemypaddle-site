/**
 * The club's private page, /club#<token> (SCRUM-95): what the service sends and how each batch reads.
 * Every word the page shows about a batch comes from here, so it can be unit tested; the page sets it
 * as text, never as HTML.
 */
import { calendarDate, clubDocumentUrl, documentMoney, TOKEN_RE } from './document';

export interface ClubPageBatch {
  reference: string;
  method: 'pickup' | 'post';
  /** SCRUM-96: 'expected' is a box the club told us it posted, not here yet ("On its way to us"). */
  status: 'expected' | 'collected' | 'invoiced' | 'paid' | 'returned' | 'cancelled';
  statusLabel: string;
  collectedOn: string;
  paddleCount: number;
  unchangedCount: number;
  returnedOn: string | null;
  turnaroundDays: number;
  expectedBackBy: string | null;
  /** adjustments: SCRUM-116 adjustment notes against the invoice (number and amount only). */
  invoice: { number: string; totalCents: number; balanceCents: number; adjustments?: { number: string; totalCents: number }[] } | null;
}

/** SCRUM-96: a pickup request, as the service sends it. */
export interface ClubPagePickup {
  reference: string;
  status: 'requested' | 'accepted' | 'rejected' | 'cancelled' | 'collected';
  statusLabel: string;
  paddleEstimate: number;
  preferredDays: string[];
  windows: string[];
  note: string | null;
  requestedOn: string;
  pickupOn: string | null;
  pickupWindow: string | null;
  turnaroundDays: number | null;
  reason: string | null;
  batchReference: string | null;
}

/** SCRUM-96: whether the club can ask for a pickup, the form's limits, and its requests. */
export interface ClubPagePickups {
  canRequest: boolean;
  blockText: string | null;
  postOnly: boolean;
  earliest: string;
  latest: string;
  minPaddles: number;
  maxDays: number;
  windows: { value: string; label: string }[];
  requests: ClubPagePickup[];
}

/** SCRUM-96: whether the club can tell us it posted a box, and the days it can give. */
export interface ClubPagePosting {
  canPost: boolean;
  blockText: string | null;
  earliest: string;
  latest: string;
}

export type ClubPageView =
  | {
      active: true; club: { name: string }; batches: ClubPageBatch[]; canPayByCard: boolean; test: boolean;
      /** SCRUM-96; absent from an older service. */
      pickups?: ClubPagePickups | null; posting?: ClubPagePosting | null;
    }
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
  invoice: { text: string; owing: string | null; href: string; linkText: string; adjustments: { text: string; href: string }[] } | null;
}

/** One batch as the page shows it. "Pay" is offered only when the service takes cards. */
export function batchCard(b: ClubPageBatch, token: string, canPayByCard: boolean): BatchCard {
  const facts: [string, string][] = [
    b.status === 'expected'
      ? ['Posted by you', `${calendarDate(b.collectedOn)}: ${paddles(b.paddleCount)}. We’ll confirm when it arrives.`]
      : [b.method === 'post' ? 'Received by post' : 'Picked up', `${calendarDate(b.collectedOn)}: ${paddles(b.paddleCount)}`],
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
          owing: inv.balanceCents > 0
            ? `${documentMoney(inv.balanceCents)} to pay${b.returnedOn ? '' : ', due before the batch comes back'}`
            : inv.balanceCents < 0 ? `${documentMoney(-inv.balanceCents)} paid over the invoice, which we’ll refund` : null,
          href: clubDocumentUrl(inv.number, token),
          linkText: inv.balanceCents > 0 && canPayByCard ? 'View, print or pay by card' : 'View or print',
          // SCRUM-116: the club's link opens its adjustment notes too.
          adjustments: (inv.adjustments ?? []).map((a) => ({ text: `Adjustment note ${a.number}: reduced by ${documentMoney(a.totalCents)}`, href: clubDocumentUrl(a.number, token) })),
        }
      : null,
  };
}

/** The line under the club's name: what's open. */
export function clubSummary(v: Extract<ClubPageView, { active: true }>): string {
  if (v.batches.length === 0) return 'No batches yet. Once we’ve picked up or received your paddles, the batch shows here.';
  const coming = v.batches.filter((b) => b.status === 'expected').length;
  const open = v.batches.filter((b) => !b.returnedOn && b.status !== 'expected').length;
  // Only what is owed: an overpaid invoice (SCRUM-101, SCRUM-116) is refunded, never set against another.
  const owing = v.batches.reduce((sum, b) => sum + Math.max(0, b.invoice?.balanceCents ?? 0), 0);
  const parts = [open === 0 ? (coming ? 'Nothing is with us yet.' : 'Every batch is back with you.') : `${open} ${open === 1 ? 'batch is' : 'batches are'} with us.`];
  if (coming) parts.push(`${coming} ${coming === 1 ? 'box is' : 'boxes are'} on the way to us.`);
  if (owing > 0) parts.push(`${documentMoney(owing)} to pay.`);
  return parts.join(' ');
}

export interface PickupCard {
  heading: string;
  status: string;
  facts: [string, string][];
  /** Rejected or cancelled: what we said, as we typed it. */
  reason: string | null;
}

const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`);

/** SCRUM-96: one pickup request as the page shows it. */
export function pickupCard(p: ClubPagePickup): PickupCard {
  const facts: [string, string][] = [];
  if ((p.status === 'accepted' || p.status === 'collected') && p.pickupOn) {
    facts.push([p.status === 'collected' ? 'Picked up' : 'Pickup', `${calendarDate(p.pickupOn)}, ${p.pickupWindow ?? ''}`.replace(/, $/, '')]);
  }
  facts.push(['Paddles (roughly)', String(p.paddleEstimate)]);
  if (p.status === 'requested' || p.status === 'rejected') facts.push(['Days you gave', `${list(p.preferredDays.map(calendarDate))} (${list(p.windows).toLowerCase()})`]);
  if (p.status === 'accepted' && p.turnaroundDays) facts.push(['Turnaround', `${p.turnaroundDays} business days from the pickup`]);
  if (p.batchReference) facts.push(['Batch', p.batchReference]);
  facts.push(['Asked on', calendarDate(p.requestedOn)]);
  return { heading: `Pickup ${p.reference}`, status: p.statusLabel, facts, reason: p.status === 'rejected' || p.status === 'cancelled' ? p.reason : null };
}

/** SCRUM-96: confirmed pickups first, soonest first; then the rest, newest first. */
export function splitPickups(requests: ClubPagePickup[]): { upcoming: ClubPagePickup[]; others: ClubPagePickup[] } {
  const upcoming = requests.filter((p) => p.status === 'accepted').sort((a, b) => (a.pickupOn ?? '').localeCompare(b.pickupOn ?? ''));
  return { upcoming, others: requests.filter((p) => p.status !== 'accepted') };
}
