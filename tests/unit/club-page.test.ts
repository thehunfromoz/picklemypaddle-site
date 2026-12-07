// SCRUM-95: how the club's private page reads each batch (the page sets these strings as text).
import { describe, expect, it } from 'vitest';
import { batchCard, clubSummary, clubToken, type ClubPageBatch } from '../../src/lib/club-page';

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
      href: `/club/invoice?n=PMP-INV-0042#${TOKEN}`, linkText: 'View, print or pay by card',
    });
    // Card payment off: the link doesn't promise it.
    expect(batchCard(batch({ invoice: { number: 'PMP-INV-0042', totalCents: 10800, balanceCents: 10800 } }), TOKEN, false).invoice!.linkText).toBe('View or print');
  });

  it('a paid, returned batch: the return date instead of an expected one, and nothing owing', () => {
    const c = batchCard(batch({ status: 'returned', statusLabel: 'Returned', method: 'post', returnedOn: '2026-12-15', expectedBackBy: null, invoice: { number: 'PMP-INV-0042', totalCents: 10800, balanceCents: 0 } }), TOKEN, true);
    expect(c.facts).toEqual([['Received by post', '7 December 2026: 3 paddles'], ['Posted back', '15 December 2026']]);
    expect(c.invoice).toMatchObject({ owing: null, linkText: 'View or print' });
  });

  it('sums up what is open and owing', () => {
    const base = { active: true as const, club: { name: 'Inner West PC' }, canPayByCard: false, test: false };
    expect(clubSummary({ ...base, batches: [] })).toMatch(/^No batches yet/);
    expect(clubSummary({ ...base, batches: [batch(), batch({ invoice: { number: 'PMP-INV-0001', totalCents: 5400, balanceCents: 5400 } })] })).toBe('2 batches are with us. A$54.00 to pay.');
    expect(clubSummary({ ...base, batches: [batch({ returnedOn: '2026-12-15' })] })).toBe('Every batch is back with you.');
  });
});
