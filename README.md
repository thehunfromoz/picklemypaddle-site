# picklemypaddle-site

Website for **PickleMyPaddle**, a pickleball paddle re-grit service: one scrolling landing page
(how it works, pricing, before-and-after gallery, testimonials, order form) plus About, FAQ, Clubs,
Blog, Privacy and Terms pages.

Built with Astro 7 and Tailwind CSS v4, starting from
[Small Business Starter v2](https://github.com/alancuenca/small-business-starter-v2) (MIT).
Jira epic: SCRUM-7 · Platform: SCRUM-6.

## Run it on the Mac

```bash
npm install --global pnpm@10.18.0   # once (Node 25+ has no corepack; on Node 22-24 `corepack enable` also works)
pnpm install             # first run creates pnpm-lock.yaml: commit it
pnpm dev                 # http://localhost:4321
```

## Edit content

| What | Where |
| --- | --- |
| Prices, how-it-works steps, nav | `src/data/siteData.ts` |
| Testimonials (with permission; `"incentive": "launch-free-regrit"` for a launch-offer customer adds the footnote, SCRUM-87) | `src/data/testimonials.json` |
| FAQ | `src/data/faq.ts` |
| Privacy policy / terms (drafts, need legal review) | `src/data/privacy.ts`, `src/data/terms.ts`; the GST sentence is never typed: it is the service's wording (`src/lib/pricing.ts`, `components/GstNote.astro`, parity-tested) |
| Blog posts | `src/content/blog/<lang>/<slug>.md` (only `en/` today), or the blog editor below |
| Colours, fonts, spacing (brand C3b) | `src/styles/theme.css` |
| Photos | `src/assets/images/{hero,about,gallery}/` (see `src/config/images.ts`) |

Text written as `[To confirm: …]` is a placeholder. It shows highlighted on staging, and
`pnpm check:placeholders` (run on release) fails while any remain.

Gallery photos are paired by name: `my-paddle-before.jpg` + `my-paddle-after.jpg`.

### Blog editor (Keystatic, staging only; SCRUM-34)

Write posts in a browser from any device on the tailnet:
**https://home-vps1.tail8bc7ae.ts.net:8444/keystatic**, signed in with GitHub.

- Saving works on a `blog/…` branch (`main` is protected). When a post is ready, open a pull
  request from the editor; CI checks it, and merging publishes it to staging (and to production
  with the next release).
- Fields: title (and the web address made from it), short SEO title, summary (70 to 160
  characters, the search-result description), date, author, tags, optional cover image (its
  alt text is required; the build fails without it), draft, body. The body's headings start at
  Heading 2: the title is the page's only top-level heading.
- English posts are at `/blog/<slug>`, as before. Languages are listed in
  `src/config/i18n.ts`; adding one gives it `src/content/blog/<lang>/`, its own editor
  collection, and `/<lang>/blog/<slug>` pages with `hreflang` links between translations.
- The feed is `/rss.xml`.
- The editor is a separate image (`Dockerfile.editor`, `pnpm build:editor`), built from
  `astro.editor.config.mjs` and `keystatic.config.ts`. The public build (`astro.config.mjs`)
  never includes it, and CI fails if the public image answers `/keystatic`. How it runs on
  staging, and how to set up its GitHub App: `picklemypaddle-infra/runbooks/staging-home-server.md`.

## Tests

```bash
pnpm test:unit                         # order-form rules, pricing, gallery pairing (Vitest)
pnpm test:e2e                          # builds, then functional + accessibility tests (Playwright)
BASE_URL=http://home-server:8088 pnpm test:e2e   # same tests plus security headers, against staging
```

## Search and sharing

Titles are `<page> · PickleMyPaddle` (60 characters at most; a blog post can set `seoTitle` in its front
matter) and every page has its own 70 to 160 character description. `/sitemap.xml` and `/robots.txt` are
generated from `SITE_URL` (`src/pages/sitemap.xml.ts`, `robots.txt.ts`) and a new page is listed
automatically. Structured data (Organization and Service on the home page, FAQPage from `src/data/faq.ts`)
is built in `src/lib/schema.ts`, typed with schema-dts so `pnpm check` rejects properties schema.org does
not have. `tests/e2e/seo.spec.ts` checks all of it. Staging is kept out of search by its gateway, not by
this image: see the infra repo.

## Performance budget

`pnpm check:lighthouse` audits the built site (`dist/`, so run `pnpm build` first or let it build) in
Lighthouse's mobile emulation and fails if the median of three runs breaks `lighthouse-budget.json`:
Performance ≥90, Accessibility 100, Best practices ≥95, SEO ≥95, LCP <2.5 s, CLS <0.1, and on `/`
under 50 KB of JavaScript and under 1 MB in total. It also caps the page structure (at most 2
render-blocking requests, 20 requests, nothing from another origin, fonts with `font-display`,
responsive images), which a score alone does not show. CI runs it on every pull request; on failure the
full HTML reports are attached to the run as the `report` artifact.

```bash
pnpm check:lighthouse                         # all pages, 3 runs each
pnpm check:lighthouse --runs=1 --only=/,/faq  # a quicker look
```

It needs Node 22.19 or newer (Lighthouse 13). A score cannot see script-gated behaviour such as a menu
that only works once JavaScript has loaded (SCRUM-39); `tests/e2e/mobile-menu.spec.ts` guards that.

## Deploy

Every merge to `main` runs CI (`.github/workflows/ci.yml`): unit tests, functional and
accessibility tests, secret scan, Docker build, header/CSP tests against the container and an
image vulnerability scan. It then publishes `ghcr.io/thehunfromoz/picklemypaddle-site:staging`,
which home-server picks up automatically within about 2 minutes (see `picklemypaddle-infra/runbooks/staging-home-server.md`).

The image serves the static site with Caddy (`deploy/Caddyfile`) and sets a strict
Content-Security-Policy and other security headers. Runtime settings: `SITE_ADDRESS`,
`ORDER_API_ORIGIN`, `HSTS`.

## Ordering (SCRUM-65 to 70, SCRUM-40)

- The form posts to `/api/orders` on the same origin (`PUBLIC_ORDER_API_URL`, default `/api/orders`;
  an empty value builds with ordering off). The gateway sends `/api/*` to picklemypaddle-integrations.
- When someone first touches the form, it asks the service for a form token
  (`GET /api/orders/form`). If that fails (production answers 503 until orders are switched on),
  the "Online ordering opens soon" email notice shows. Not on page load, so a closed service never
  puts an error in the console.
- Photos are shrunk in the browser to 2560 px JPEG (`src/scripts/photo-resize.ts`) and uploaded with
  progress. Field errors from the service land on the same fields as the browser's own.
- Local pickup area (SCRUM-102): the site OWNS `src/lib/service-area-suburbs.json` (the single source of
  truth for the suburb list) and `src/lib/service-area.ts`, and the map `public/images/service-area.svg`.
  Integrations holds byte-identical copies of the two `src/lib` files (`src/clubs/`) and checks them
  against this repo's `main`: change them here first, then copy to integrations. Don't hand-edit the list in code.
  The live list and map are the smaller LAUNCH area (about 35 minutes off-peak; list version `2026-11-11-launch-35`).
  The wider original, kept for a possible later pickup area, is `service-area-suburbs-wide.json` and
  `public/images/service-area-wide.svg`: nothing imports or serves them at launch. The map and list name
  suburbs only, never a starting point or an address.
- Validation rules: `src/lib/order-rules.ts` is a byte-identical copy of integrations
  `src/orders/rules.ts`; `tests/unit/order-rules-parity.test.ts` compares them (always in CI).
  Change the rules in integrations first, then copy the file here.
- Brand and model suggestions come from `src/data/paddle-brands.json` (free text always works).
  Set `"reviewed": true` once the list is checked; until then a `[To confirm: …]` marker blocks release.
- After an order the customer sees the reference and their private status link,
  `/order/status#<token>` (`src/pages/order/status.astro`): noindex, `no-referrer`, `no-store`, and
  never in the sitemap. The token stays in the URL fragment and is sent only in a POST body.
- `tests/e2e/order-smoke.spec.ts` places a real order on staging (`EXPECT_STAGING=1` only).

## Club agreement page (SCRUM-94)

`/club/agreement#<token>` is the printable page of the club agreement a club was emailed (browser print, no
PDF engine), like `/club/invoice`: the token stays in the fragment and goes in a POST body to
`/api/clubs/agreement`; the page is noindex, no-referrer, never cached (`deploy/Caddyfile`) and not in the
sitemap. It shows the version as it was sent, the club's Schedule, and whether it has been accepted. Every
word comes from the service and is set as text, never as HTML.
## Club page (SCRUM-95)

`/club#<token>` is the club's own private page, emailed to its contacts (one link per club, no login): its
batches (collected or received, paddles, status, returned date, expected back by with the batch's
turnaround) and invoices, each linked to `/club/invoice?n=…#<the same token>` to view, print or pay by card.
The token stays in the fragment and goes in a POST body to `/api/clubs/page`; every word is set as text
(`src/lib/club-page.ts` makes the strings, unit tested). A club no longer Active sees "this link is no longer
active". Without a token, or with one that isn't valid, the page offers "Email me my club link"
(`/api/clubs/link`, the same answer whatever the address). noindex, no-referrer, never cached
(`deploy/Caddyfile`, exactly `/club`, never `/clubs`) and not in the sitemap. Tags (SCRUM-97) and upcoming
pickups (SCRUM-96) come later.

**Refunds and adjustments (SCRUM-101, SCRUM-116, decided 9 Dec 2026):** an invoice's adjustment notes are
listed under it on the club page, each opening with the club's token. The invoice page lists money paid back
and the adjustment notes, and only then a balance line ("Still to pay", "Nothing more to pay" or "Paid over
the invoice, which we'll refund"); with neither, payment is in full and there is no balance line, as before.
Attila's write-off reasons are never sent to the site.

**Earlier notes on a later one (SCRUM-116 UAT, 10 Dec 2026):** a note issued after others on the same invoice
lists them ("Earlier credit notes on this invoice", or adjustment notes once GST-registered), each linking to
its own page with the same token, and "Total credited on this invoice", all from the frozen note
(`earlierNotes`, `totalCreditedCents`). First notes and older notes show neither. The service shows a batch
written off in full with nothing paid as "Settled" (its `statusLabel`); the site shows the label as sent.

## Clubs page form (SCRUM-93)

The Clubs page has its own "Talk to us about your club" form (`ClubLeadForm.astro`, `scripts/club-lead.ts`,
rules in `lib/club-lead.ts`, mirrored by integrations `src/clubs/leads.ts`). It posts JSON to
`/api/clubs/lead` after fetching a form token from `/api/clubs/lead/form` on first touch (like the order
form), with a honeypot. No third-party origin is involved (HubSpot Meetings can't be embedded under our
CSP). Nothing about members and no street address is asked for. If the service is closed or away the form
gives way to the email address. Its e2e spec (`club-lead.spec.ts`) checks CSP, axe and the posted fields.

## Before launch

- [ ] Replace every `[To confirm: …]` placeholder (`pnpm build && pnpm check:placeholders`)
- [ ] Add real photos (hero, about, at least 3 before-and-after pairs)
- [ ] `pnpm brand:og` to generate the social preview image and touch icon; commit the PNGs
- [ ] Legal review of privacy policy and terms
- [x] Order form wired to picklemypaddle-integrations (`/api/orders`, SCRUM-68)
- [ ] Check the brand and model list and set `"reviewed": true` in `src/data/paddle-brands.json` (SCRUM-40)
- [ ] Switch production orders on (infra production runbook) only after SCRUM-8, SCRUM-21 and SCRUM-75
