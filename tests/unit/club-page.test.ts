// SCRUM-95: how the club's private page reads each batch (the page sets these strings as text).
import { describe, expect, it } from 'vitest';
import { batchCard, clubSummary, clubToken, pickupCard, splitPickups, type ClubPageBatch, type ClubPagePickup } from '../../src/lib/club-page';

const TOKEN = 'T'.repeat(43);
const batch = (over: Partial<ClubPageBatch> = {}): ClubPageBatch => ({
  reference: 'PMPB-4K7QX', method: 'pickup', status: 'collected', statusLabel: 'Collected', collectedOn: '2026-12-07', paddleCount: 3,
  unchangedCount: 0, returnedOn: null, turnaroundDays: 10, expectedBackBy: '2026-12-21', invoice: null, ...over,
});

describe('the club page', () => {
  it('takes the token from the fragment only when it is well formed', () => {
    expect(clubToken(`#${TOKEN}`)).toBe(TOKEN);
    expect(clubToken('')).toBeNull();
    expect(clubToken('#short')).toBeNull();
    expect(clubToken(`#${TOKEN}x`)).toBeNull();
  });

  it('a batch with us: when it came in and when to expect it back, with its turnaround', () => {
    expect(batchCard(batch(), TOKEN, true)).toEqual({
      heading: 'Batch PMPB-4K7QX', status: 'Collected',
      facts: [['Picked up', '7 December 2026: 3 paddles'], ['Expected back by', '21 December 2026 (10 business days)']],
      invoice: null,
    });
    expect(batchCard(batch({ method: 'post', paddleCount: 1 }), TOKEN, true).facts[0]).toEqual(['Received by post', '7 December 2026: 1 paddle']);
  });

  it('an invoiced batch: the invoice, what is owing and a link to view, print or pay with the club’s own token', () => {
    const c = batchCard(batch({ status: 'invoiced', statusLabel: 'Invoiced', unchangedCount: 1, invoice: { number: 'PMP-INV-0042', totalCents: 10800, balanceCents: 10800 } }), TOKEN, true);
    expect(c.facts).toContainEqual(['Not re-gritted', '1 paddle, not charged']);
    expect(c.invoice).toEqual({
      text: 'Invoice PMP-INV-0042: A$108.00', owing: 'A$108.00 to pay, due before the batch comes back',
      href: `/club/invoice?n=PMP-INV-0042#${TOKEN}`, linkText: 'View, print or pay by card', adjustments: [],
    });
    // Card payment off: the link doesn't promise it.
    expect(batchCard(batch({ invoice: { number: 'PMP-INV-0042', totalCents: 10800, balanceCents: 10800 } }), TOKEN, false).invoice!.linkText).toBe('View or print');
  });

  it('a paid, returned batch: the return date instead of an expected one, and nothing owing', () => {
    const c = batchCard(batch({ status: 'returned', statusLabel: 'Returned', method: 'post', returnedOn: '2026-12-15', expectedBackBy: null, invoice: { number: 'PMP-INV-0042', totalCents: 10800, balanceCents: 0 } }), TOKEN, true);
    expect(c.facts).toEqual([['Received by post', '7 December 2026: 3 paddles'], ['Posted back', '15 December 2026']]);
    expect(c.invoice).toMatchObject({ owing: null, linkText: 'View or print' });
  });

  it('SCRUM-116 and SCRUM-101: adjustment notes open with the club’s token; a returned batch owing again, or overpaid', () => {
    const adjusted = batchCard(batch({ status: 'invoiced', invoice: { number: 'PMP-INV-0042', totalCents: 10800, balanceCents: 8800, adjustments: [{ number: 'PMP-CN-0007', totalCents: 2000 }] } }), TOKEN, false);
    expect(adjusted.invoice).toMatchObject({ owing: 'A$88.00 to pay, due before the batch comes back', adjustments: [{ text: 'Adjustment note PMP-CN-0007: reduced by A$20.00', href: `/club/invoice?n=PMP-CN-0007#${TOKEN}` }] });
    const back = batchCard(batch({ status: 'returned', returnedOn: '2026-12-15', expectedBackBy: null, invoice: { number: 'PMP-INV-0042', totalCents: 10800, balanceCents: 2000 } }), TOKEN, true);
    expect(back.invoice).toMatchObject({ owing: 'A$20.00 to pay', linkText: 'View, print or pay by card' });
    const over = batchCard(batch({ status: 'paid', invoice: { number: 'PMP-INV-0042', totalCents: 10800, balanceCents: -2000 } }), TOKEN, true);
    expect(over.invoice).toMatchObject({ owing: 'A$20.00 paid over the invoice, which we’ll refund', linkText: 'View or print' });
  });

  it('the summary counts only what is owed: an overpaid invoice is never set against another', () => {
    const base = { active: true as const, club: { name: 'Inner West PC' }, canPayByCard: false, test: false };
    const owes = batch({ status: 'invoiced', invoice: { number: 'PMP-INV-0042', totalCents: 10000, balanceCents: 10000 } });
    const over = batch({ reference: 'PMPB-OVER1', status: 'paid', invoice: { number: 'PMP-INV-0043', totalCents: 10000, balanceCents: -2000 } });
    expect(clubSummary({ ...base, batches: [owes, over] })).toContain('A$100.00 to pay.');
  });

  it('sums up what is open and owing', () => {
    const base = { active: true as const, club: { name: 'Inner West PC' }, canPayByCard: false, test: false };
    expect(clubSummary({ ...base, batches: [] })).toMatch(/^No batches yet/);
    expect(clubSummary({ ...base, batches: [batch(), batch({ invoice: { number: 'PMP-INV-0001', totalCents: 5400, balanceCents: 5400 } })] })).toBe('2 batches are with us. A$54.00 to pay.');
    expect(clubSummary({ ...base, batches: [batch({ returnedOn: '2026-12-15' })] })).toBe('Every batch is back with you.');
  });

  it('SCRUM-96: a box the club posted reads as posted by them, with nothing expected back yet, and is counted as on the way', () => {
    const box = batch({ status: 'expected', statusLabel: 'On its way to us', method: 'post', collectedOn: '2026-12-07', paddleCount: 9, expectedBackBy: null });
    expect(batchCard(box, TOKEN, true).facts).toEqual([['Posted by you', '7 December 2026: 9 paddles. We’ll confirm when it arrives.']]);
    const base = { active: true as const, club: { name: 'Inner West PC' }, canPayByCard: false, test: false };
    expect(clubSummary({ ...base, batches: [box] })).toBe('Nothing is with us yet. 1 box is on the way to us.');
    expect(clubSummary({ ...base, batches: [box, batch()] })).toBe('1 batch is with us. 1 box is on the way to us.');
  });
});

const pickup = (over: Partial<ClubPagePickup> = {}): ClubPagePickup => ({
  reference: 'PMPR-4K7QX', status: 'requested', statusLabel: 'Waiting for us', paddleEstimate: 12, preferredDays: ['2026-12-11', '2026-12-12'],
  windows: ['Morning', 'Evening'], note: null, requestedOn: '2026-12-08', pickupOn: null, pickupWindow: null, turnaroundDays: null, reason: null, batchReference: null, ...over,
});

describe('SCRUM-96: pickups on the club page', () => {
  it('a request waiting for us: the days and times the club gave', () => {
    expect(pickupCard(pickup())).toEqual({
      heading: 'Pickup PMPR-4K7QX', status: 'Waiting for us', reason: null,
      facts: [['Paddles (roughly)', '12'], ['Days you gave', '11 December 2026 or 12 December 2026 (morning or evening)'], ['Asked on', '8 December 2026']],
    });
  });

  it('a confirmed pickup: the day and window first, and the turnaround', () => {
    const c = pickupCard(pickup({ status: 'accepted', statusLabel: 'Confirmed', pickupOn: '2026-12-12', pickupWindow: '9:00 to 10:30', turnaroundDays: 10 }));
    expect(c.facts[0]).toEqual(['Pickup', '12 December 2026, 9:00 to 10:30']);
    expect(c.facts).toContainEqual(['Turnaround', '10 business days from the pickup']);
    expect(c.facts.map(([k]) => k)).not.toContain('Days you gave');
  });

  it('rejected or cancelled: our note as we typed it; picked up: the batch', () => {
    expect(pickupCard(pickup({ status: 'rejected', statusLabel: 'Not possible', reason: 'Away that week.' })).reason).toBe('Away that week.');
    expect(pickupCard(pickup({ status: 'cancelled', statusLabel: 'Cancelled', reason: null })).reason).toBeNull();
    const done = pickupCard(pickup({ status: 'collected', statusLabel: 'Picked up', pickupOn: '2026-12-12', pickupWindow: '9 to 10', batchReference: 'PMPB-9ABCD', reason: 'ignored' }));
    expect(done.facts[0]).toEqual(['Picked up', '12 December 2026, 9 to 10']);
    expect(done.facts).toContainEqual(['Batch', 'PMPB-9ABCD']);
    expect(done.reason).toBeNull();
  });

  it('confirmed pickups come first, soonest first; the rest keep the service’s order', () => {
    const a = pickup({ reference: 'PMPR-AAAAA', status: 'accepted', pickupOn: '2026-12-20' });
    const b = pickup({ reference: 'PMPR-BBBBB', status: 'accepted', pickupOn: '2026-12-12' });
    const c = pickup({ reference: 'PMPR-CCCCC', status: 'rejected' });
    const { upcoming, others } = splitPickups([c, a, b]);
    expect(upcoming.map((p) => p.reference)).toEqual(['PMPR-BBBBB', 'PMPR-AAAAA']);
    expect(others.map((p) => p.reference)).toEqual(['PMPR-CCCCC']);
  });
});

