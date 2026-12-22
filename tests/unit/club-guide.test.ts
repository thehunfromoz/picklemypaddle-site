// SCRUM-136: the club guide's link filter and the shape check on the service's answer.
import { describe, expect, it } from 'vitest';
import { guidePagesFrom, safeHref } from '../../src/lib/club-guide';

describe('safeHref', () => {
  it.each(['#guide-club-guide', '#guide-club-one-page', 'mailto:a@b.com', '  mailto:a@b.com  '])('keeps %s', (h) => {
    expect(safeHref(h)).toBe(h.trim());
  });
  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'java\tscript:alert(1)',
    'data:text/html,x',
    'vbscript:x',
    '//evil.example',
    'https://example.com',
    '/admin/docs',
    '#guide-other',
    '#guide-club-guide-x',
    'mailto:a@b.com?cc=x@y.com',
    'mailto:a@b.com#x',
    'mailto:',
    '',
    null,
  ])('drops %s', (h) => {
    expect(safeHref(h)).toBeNull();
  });
});

describe('guidePagesFrom', () => {
  const page = (slug: string) => ({ slug, title: 't', html: '<p>x</p>' });
  it('accepts the two pages', () => {
    expect(guidePagesFrom({ active: true, pages: [page('club-guide'), page('club-one-page')] })?.map((p) => p.slug)).toEqual(['club-guide', 'club-one-page']);
  });
  it.each([
    null,
    'x',
    {},
    { active: false, pages: [page('club-guide'), page('club-one-page')] },
    { active: true, pages: 'no' },
    { active: true, pages: [page('club-guide')] },
    { active: true, pages: [page('club-guide'), { slug: 'club-one-page', title: 't' }] },
    { active: true, pages: [page('club-guide'), { slug: 'club-one-page', title: 't', html: 5 }] },
  ])('rejects %j', (d) => {
    expect(guidePagesFrom(d)).toBeNull();
  });
});
