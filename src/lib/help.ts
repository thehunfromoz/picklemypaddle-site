/**
 * Customer help (SCRUM-121): the pages in src/content/help, as a list with their titles. A page's title
 * is its first "# " heading and its description its first paragraph, so the Markdown stays the one source.
 */
import { getCollection, type CollectionEntry } from 'astro:content';

export type HelpEntry = CollectionEntry<'help'>;

const stripMarkdown = (s: string) =>
  s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export const titleOf = (entry: HelpEntry): string => /^# +(.+?)\s*$/m.exec(entry.body ?? '')?.[1]?.replace(/[*_`]/g, '') ?? entry.id;

/** The first paragraph that isn't a heading, a quote, a list, a table, a picture or a code block. */
export function descriptionOf(entry: HelpEntry): string {
  const para = (entry.body ?? '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .find((p) => p && !/^(#|>|[-*] |\d+\. |\||!\[|```|<!--)/.test(p));
  const text = stripMarkdown(para ?? '');
  return text.length > 160 ? `${text.slice(0, 157).trimEnd()}…` : text;
}

export async function helpPages(): Promise<HelpEntry[]> {
  return (await getCollection('help')).sort((a, b) => a.id.localeCompare(b.id));
}
