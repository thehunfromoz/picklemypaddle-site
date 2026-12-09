import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { blogSchema } from './lib/blog-schema';

// Posts sit in a language folder: src/content/blog/<lang>/<slug>.md (SCRUM-34), so an
// entry's id is "<lang>/<slug>". A file outside a language folder is not picked up
// (and tests/unit/blog-content.test.ts fails on it).
const blog = defineCollection({
  loader: glob({ pattern: '*/[^_]*.md', base: './src/content/blog' }),
  schema: ({ image }) => blogSchema(image),
});

// SCRUM-121: customer help. These pages are byte-identical copies of integrations docs/customer-guide/
// (tests/unit/help-parity.test.ts compares them with that repo's main): change them there first. Only the
// customer guide is ever copied here: the admin handbook is for the admin and never reaches this site.
const help = defineCollection({
  loader: glob({ pattern: '[^_]*.md', base: './src/content/help' }),
});

export const collections = { blog, help };
