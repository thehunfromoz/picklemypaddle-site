/** Testimonials (SCRUM-33): the data file is valid, every entry has permission, 3 to show. */
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import data from '../../src/data/testimonials.json';
import Testimonials from '../../src/components/sections/Testimonials.astro';
import { LAUNCH_FOOTNOTE, loadTestimonials, testimonialProblems, type Testimonial } from '../../src/lib/testimonials';

const entry = (n: number): Testimonial => ({
  quote: `Great re-grit number ${n}, the spin is back.`,
  firstName: 'Sam',
  suburb: 'Newtown',
  date: `2026-12-0${n}`,
  permission: { given: true, at: `2026-12-0${n}`, reference: 'PMP-7K3QX' },
});

describe('testimonials data file', () => {
  it('is valid, and every entry has permission recorded', () => {
    expect(testimonialProblems(data)).toEqual([]);
    for (const t of loadTestimonials()) expect(t.permission.given).toBe(true);
  });

  it('refuses an entry without permission, or with details we never publish', () => {
    const noPermission = { ...entry(1), permission: { given: false, at: '2026-12-01', reference: 'PMP-7K3QX' } };
    expect(testimonialProblems([noPermission])).toEqual(['entry 1: permission.given must be true (no permission, no testimonial)']);
    expect(testimonialProblems([{ ...entry(1), lastName: 'Lee', email: 'sam@example.org' }]))
      .toEqual(['entry 1: unexpected field(s) lastName, email (no surnames, emails or other details)']);
    expect(testimonialProblems([{ ...entry(1), permission: { given: true, at: 'soon', reference: 'X' } }])).toHaveLength(2);
    expect(() => loadTestimonials([{ quote: 'x' }])).toThrow(/testimonials\.json is invalid/);
  });

  it('lists the newest first', () => {
    expect(loadTestimonials([entry(1), entry(3), entry(2)]).map((t) => t.date)).toEqual(['2026-12-03', '2026-12-02', '2026-12-01']);
  });
});

describe('testimonials section', () => {
  const render = async (items: Testimonial[]) => (await AstroContainer.create()).renderToString(Testimonials, { props: { items } });

  it('stays hidden with 2 testimonials', async () => {
    expect(await render([entry(1), entry(2)])).not.toContain('id="testimonials"');
  });

  it('shows with 3, as first name and suburb', async () => {
    const html = await render([entry(1), entry(2), entry(3)]);
    expect(html).toContain('id="testimonials"');
    expect((html.match(/<figure/g) ?? []).length).toBe(3);
    expect(html).toContain('Sam</span>');
    expect(html).toContain('Newtown</span>');
  });
});

describe('launch-offer marker (SCRUM-87)', () => {
  const render = async (items: Testimonial[]) => (await AstroContainer.create()).renderToString(Testimonials, { props: { items } });
  const marked = (n: number): Testimonial => ({ ...entry(n), incentive: 'launch-free-regrit' });

  it('accepts "launch-free-regrit" and refuses any other incentive', () => {
    expect(testimonialProblems([marked(1)])).toEqual([]);
    expect(testimonialProblems([{ ...entry(1), incentive: 'paid-review' }])).toEqual(['entry 1: incentive must be one of launch-free-regrit']);
    expect(testimonialProblems([{ ...entry(1), incentive: true }])).toEqual(['entry 1: incentive must be one of launch-free-regrit']);
  });

  it('marks only the testimonial with the incentive, linked to one footnote with an accessible name', async () => {
    const html = await render([entry(1), marked(2), entry(3)]);
    const markers = [...html.matchAll(/<a href="#testimonials-footnote"[^>]*data-testid="incentive-marker"[^>]*>(.*?)<\/a>/g)];
    expect(markers).toHaveLength(1);
    expect(markers[0]![1]).toContain('<span aria-hidden="true">*</span>');
    expect(markers[0]![1]).toContain('<span class="sr-only">Note: received a free re-grit</span>');
    // The marker sits in the marked testimonial's caption (entry 2 is the middle one, newest first).
    const figures = html.split('<figure').slice(1);
    expect(figures.map((f) => f.includes('incentive-marker'))).toEqual([false, true, false]);
    expect((html.match(/id="testimonials-footnote"/g) ?? []).length).toBe(1);
    expect(LAUNCH_FOOTNOTE).toBe('Received a free re-grit as part of our launch offer.');
    expect(html).toContain(LAUNCH_FOOTNOTE);
  });

  it('shows no marker and no footnote when no one is marked', async () => {
    const html = await render([entry(1), entry(2), entry(3)]);
    expect(html).not.toContain('incentive-marker');
    expect(html).not.toContain('testimonials-footnote');
    expect(html).not.toContain(LAUNCH_FOOTNOTE);
  });
});

describe('the review form never mentions a reward (SCRUM-87, decided 30 Oct 2026)', () => {
  it('has no launch offer, reward or free re-grit in its copy', () => {
    const page = readFileSync(new URL('../../src/pages/order/status.astro', import.meta.url), 'utf8');
    const form = /<section id="review"[\s\S]*?<\/section>/.exec(page)?.[0];
    expect(form).toBeDefined();
    expect(form).toContain('How did we do?');
    expect(form).not.toMatch(/launch|reward|incentive|\bfree\b|discount|\bcode\b|in exchange|in return for/i);
  });
});
