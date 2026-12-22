/**
 * The club guide on the club's private page (SCRUM-136).
 *
 * The service sends the guide as HTML built from our own Markdown, and only to a club with its link. The page still
 * treats it as foreign: it is parsed without running anything (DOMParser makes an inert document), rebuilt from a short
 * list of tags with no attributes except a safe `href` on links, and anything else is dropped (its words are kept).
 * No script, style, image, form or handler can get through, which also keeps the page inside its content security policy.
 */
export const GUIDE_PAGES = ['club-guide', 'club-one-page'] as const;
export type GuidePageSlug = (typeof GUIDE_PAGES)[number];

export interface GuidePage {
  slug: GuidePageSlug;
  title: string;
  html: string;
}

/** Tags kept as they are. Headings move down two levels: the page already has its own h1 and the section's h2. */
const KEEP = new Set(['p', 'ul', 'ol', 'li', 'strong', 'em', 'code', 'br', 'hr', 'blockquote', 'table', 'thead', 'tbody', 'tr', 'th', 'td']);
const HEADING: Record<string, string> = { h1: 'h3', h2: 'h4', h3: 'h5', h4: 'h6', h5: 'h6', h6: 'h6' };
/** Tags dropped with everything inside them. */
const DROP = new Set(['script', 'style', 'template', 'iframe', 'object', 'embed', 'svg', 'math', 'noscript', 'form', 'link', 'meta', 'base', 'title', 'head']);

/** The one kind of link between guide pages, and email. Anything else loses its link and keeps its words. */
export function safeHref(href: string | null): string | null {
  if (!href) return null;
  const h = href.trim();
  if (/^#guide-(club-guide|club-one-page)$/.test(h)) return h;
  if (/^mailto:[^\s?#]+@[^\s?#]+$/i.test(h)) return h;
  return null;
}

function copy(from: Node, into: Node, doc: Document): void {
  for (const n of Array.from(from.childNodes)) {
    if (n.nodeType === 3) {
      into.appendChild(doc.createTextNode(n.textContent ?? ''));
      continue;
    }
    if (n.nodeType !== 1) continue; // comments, processing instructions: dropped
    const src = n as Element;
    const tag = src.tagName.toLowerCase();
    if (DROP.has(tag)) continue;
    if (tag === 'a') {
      const href = safeHref(src.getAttribute('href'));
      if (!href) {
        copy(src, into, doc); // the words stay, the link goes
        continue;
      }
      const a = doc.createElement('a');
      a.setAttribute('href', href);
      a.className = 'font-semibold text-primary underline';
      copy(src, a, doc);
      into.appendChild(a);
      continue;
    }
    const out = KEEP.has(tag) ? tag : HEADING[tag];
    if (!out) {
      copy(src, into, doc); // an unknown tag: its words stay, the tag goes
      continue;
    }
    const e = doc.createElement(out);
    copy(src, e, doc);
    into.appendChild(e);
  }
}

/** The page's HTML as a safe element, or null when it holds nothing. */
export function cleanGuideHtml(html: string, doc: Document = document): HTMLElement | null {
  const parsed = new DOMParser().parseFromString(`<!doctype html><body>${html}`, 'text/html');
  const box = doc.createElement('div');
  copy(parsed.body, box, doc);
  return box.textContent?.trim() ? box : null;
}

/** The service's answer, or null if it isn't what we expect (the guide is then simply not shown). */
export function guidePagesFrom(data: unknown): GuidePage[] | null {
  const d = data as { active?: unknown; pages?: unknown } | null;
  if (!d || d.active !== true || !Array.isArray(d.pages)) return null;
  const pages: GuidePage[] = [];
  for (const slug of GUIDE_PAGES) {
    const p = d.pages.find((x) => (x as { slug?: unknown })?.slug === slug) as { title?: unknown; html?: unknown } | undefined;
    if (!p || typeof p.title !== 'string' || typeof p.html !== 'string') return null;
    pages.push({ slug, title: p.title, html: p.html });
  }
  return pages;
}
