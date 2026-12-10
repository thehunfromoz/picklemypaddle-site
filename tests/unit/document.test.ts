/** Website side of SCRUM-84: the printable receipt's address and wording helpers. */
import { describe, expect, it } from 'vitest';
import { calendarDate, clubDocumentUrl, clubPaymentLines, displayHeading, documentMeta, documentMoney, documentParams, documentUrl, earlierNotes, paidLine, shownNotes, subtotalRows, THANK_YOU_NOTE, type DocumentView } from '../../src/lib/document';

const TOKEN = 'T'.repeat(43);
const view = (over: Partial<DocumentView['snapshot']> = {}, paid: DocumentView['paid'] = { on: '2026-11-03', method: 'card' }): DocumentView => ({
  sha256: 'x',
  paid,
  snapshot: {
    v: 1, number: 'PMP-INV-0001', kind: 'receipt', heading: 'Invoice', issuedOn: '2026-11-03', treatment: 'not_registered', test: false,
    seller: { name: 'PickleMyPaddle', abn: '[To confirm: ABN]', email: 'info@picklemypaddle.com', website: 'www.picklemypaddle.com' },
    buyer: { name: 'Sam Player' }, reference: 'PMP-ABCDE', lines: [], totalCents: 7170, gstCents: 0, gstLine: 'No GST has been charged', notes: [], ...over,
  },
});

describe('earlier adjustment notes on a later one (SCRUM-116 UAT)', () => {
  const note = { kind: 'credit_note' as const, heading: 'Credit note' as const, number: 'PMP-CN-0002', totalCents: 3400 };
  it('lists each earlier note and the total credited, from the frozen note', () => {
    expect(earlierNotes(view({ ...note, earlierNotes: [{ number: 'PMP-CN-0001', issuedOn: '2026-12-09', totalCents: 2000 }], totalCreditedCents: 5400 }).snapshot)).toEqual({
      heading: 'Earlier credit notes on this invoice',
      notes: [{ number: 'PMP-CN-0001', text: ' of 9 December 2026: A$20.00' }],
      total: 'Total credited on this invoice: A$54.00',
    });
    expect(earlierNotes(view({ ...note, heading: 'Adjustment note', earlierNotes: [{ number: 'PMP-CN-0001', issuedOn: '2026-12-09', totalCents: 1100 }], totalCreditedCents: 2200 }).snapshot)?.heading).toBe('Earlier adjustment notes on this invoice');
  });
  it('nothing for a first note, a note from before, or an invoice', () => {
    expect(earlierNotes(view(note).snapshot)).toBeNull();
    expect(earlierNotes(view({ ...note, earlierNotes: [] }).snapshot)).toBeNull();
    expect(earlierNotes(view({ kind: 'invoice', earlierNotes: [{ number: 'PMP-CN-0001', issuedOn: '2026-12-09', totalCents: 1 }] }).snapshot)).toBeNull();
  });
});

describe('printable documents', () => {
  it('links the number in the query and keeps the token in the fragment', () => {
    expect(documentUrl('PMP-INV-0001', TOKEN)).toBe(`/order/document?n=PMP-INV-0001#${TOKEN}`);
    expect(documentParams('?n=PMP-CN-0012', `#${TOKEN}`)).toEqual({ number: 'PMP-CN-0012', token: TOKEN });
    for (const [search, hash] of [['?n=PMP-INV-1', `#${TOKEN}`], ['?n=../x', `#${TOKEN}`], ['', `#${TOKEN}`], ['?n=PMP-INV-0001', '#short'], ['?n=PMP-INV-0001', '']]) {
      expect(documentParams(search!, hash!), `${search} ${hash}`).toBeNull();
    }
  });

  it('words a paid invoice "Invoice: paid", keeps a credit note’s heading, and shows money to the cent', () => {
    expect(displayHeading(view())).toBe('Invoice: paid');
    expect(displayHeading(view({ heading: 'Tax invoice' }))).toBe('Tax invoice: paid');
    expect(displayHeading(view({}, null))).toBe('Invoice');
    expect(displayHeading(view({ kind: 'credit_note', heading: 'Credit note' }))).toBe('Credit note');
    expect(paidLine(view())).toBe('Paid in full by card on 3 November 2026.');
    expect(paidLine(view({ kind: 'credit_note', heading: 'Credit note' }, { on: '2026-11-05', method: 'card refund' }))).toBe('Refunded to the card on 5 November 2026.');
    expect(documentMoney(6000)).toBe('A$60.00');
    expect(documentMoney(-6000)).toBe('−A$60.00');
    expect(calendarDate('2027-03-01')).toBe('1 March 2027');
  });
});

describe('a paid invoice’s notes (SCRUM-111)', () => {
  const notes = ['All items are taxable sales.', 'Payment is due before your paddles are returned (dropped off or posted back).', 'How to pay: PayID…', 'Payment is in full for each invoice.'];
  const v = (kind: string, paid: boolean) => ({ sha256: 'x', paid: paid ? { on: '2026-12-08', method: 'card' } : null, snapshot: { kind, notes } }) as unknown as DocumentView;
  it('drops how and when to pay once paid in full and thanks the club; unpaid invoices and credit notes keep theirs', () => {
    expect(shownNotes(v('invoice', true))).toEqual(['All items are taxable sales.', THANK_YOU_NOTE]);
    expect(THANK_YOU_NOTE).toBe('Thank you for your business.');
    expect(shownNotes(v('invoice', false))).toEqual(notes);
    expect(shownNotes(v('credit_note', true))).toEqual(notes);
    expect(shownNotes(v('receipt', true))).toEqual(notes); // a retail receipt is always paid: shown as issued
  });
});

describe('club invoices (SCRUM-85)', () => {
  it('lists the payments received, with no balance line while nothing was paid back or adjusted: payment is in full', () => {
    const base = { sha256: 'x', paid: null, snapshot: {} as DocumentView['snapshot'] };
    const none = { refunds: [], adjustments: [], balance: null };
    expect(clubPaymentLines({ ...base, balanceCents: 27000, payments: [] })).toEqual({ payments: [], ...none });
    expect(clubPaymentLines({ ...base, balanceCents: 0, payments: [{ method: 'cash', amountCents: 27000, paidOn: '2026-11-05' }] }))
      .toEqual({ payments: ['A$270.00 by cash on 5 November 2026'], ...none });
    // An old part payment still in the data shows as a payment, with no "Still owing" line.
    expect(clubPaymentLines({ ...base, balanceCents: 17000, payments: [{ method: 'PayID', amountCents: 10000, paidOn: '2026-11-04' }] }))
      .toEqual({ payments: ['A$100.00 by PayID on 4 November 2026'], ...none });
    expect(clubPaymentLines(base)).toEqual({ payments: [], ...none }); // a credit note, or an older service
  });

  it('SCRUM-101 and SCRUM-116: money paid back and adjustment notes, then what is left to pay', () => {
    const base = { sha256: 'x', paid: null, snapshot: {} as DocumentView['snapshot'], payments: [{ method: 'card', amountCents: 10800, paidOn: '2026-11-04' }] };
    const refunded = clubPaymentLines({ ...base, balanceCents: 2000, refunds: [{ method: 'card', amountCents: 2000, refundedOn: '2026-11-06' }] });
    expect(refunded).toEqual({ payments: ['A$108.00 by card on 4 November 2026'], refunds: ['A$20.00 paid back by card on 6 November 2026'], adjustments: [], balance: 'Still to pay: A$20.00' });
    const adjusted = clubPaymentLines({ ...base, balanceCents: -2000, adjustments: [{ number: 'PMP-CN-0007', issuedOn: '2026-11-06', totalCents: 2000 }] });
    expect(adjusted).toMatchObject({ adjustments: ['PMP-CN-0007 of 6 November 2026: invoice reduced by A$20.00'], balance: 'Paid over the invoice: A$20.00, which we’ll refund' });
    expect(clubPaymentLines({ ...base, balanceCents: 0, adjustments: [{ number: 'PMP-CN-0007', issuedOn: '2026-11-06', totalCents: 2000 }] }).balance).toBe('Nothing more to pay.');
    // Overpaid with neither (a second payment): still said, as on the club page.
    expect(clubPaymentLines({ ...base, balanceCents: -500 }).balance).toBe('Paid over the invoice: A$5.00, which we’ll refund');
  });

  it('SCRUM-116: an invoice settled by an adjustment note says so', () => {
    expect(paidLine(view({ kind: 'invoice' }, { on: '2026-11-06', method: 'adjustment note' }))).toBe('Settled in full by adjustment note on 6 November 2026.');
    expect(paidLine(view({ kind: 'invoice' }, { on: '2026-11-06', method: 'PayID and adjustment note' }))).toBe('Settled in full by PayID and adjustment note on 6 November 2026.');
  });

  it('links the club invoice page with the token in the fragment', () => {
    expect(clubDocumentUrl('PMP-INV-0042', TOKEN)).toBe(`/club/invoice?n=PMP-INV-0042#${TOKEN}`);
  });
  it('names a batch "Club batch" and shows the due date; an order stays "Order"', () => {
    expect(documentMeta(view({ reference: 'PMPB-4K7QX', dueOn: '2026-11-18' }).snapshot)).toEqual([
      ['Number', 'PMP-INV-0001'], ['Date of issue', '3 November 2026'], ['Club batch', 'PMPB-4K7QX'], ['Due by', '18 November 2026'],
    ]);
    expect(documentMeta(view().snapshot)[2]).toEqual(['Order', 'PMP-ABCDE']);
  });
  it('shows a subtotal and GST line only on a GST-exclusive document', () => {
    expect(subtotalRows(view().snapshot)).toEqual([]);
    expect(subtotalRows(view({ treatment: 'gst_exclusive', subtotalCents: 124200, gstCents: 12420, totalCents: 136620 }).snapshot)).toEqual([
      ['Subtotal (excluding GST)', 'A$1242.00'], ['GST (10%)', 'A$124.20'],
    ]);
  });
});
