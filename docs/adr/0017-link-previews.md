# 17. Link previews and the JSON-LD Person

- Status: accepted
- Date: 2026-12-18

## Context

A shared link to the site showed only the page title and the description. trail and solar carry Open Graph and Twitter tags, a picture for the preview, and a schema.org `Person` for search engines; circuit has the same content (ADR 6) and the same kind of address (ADR 9).

## Decision

- `index.html` carries the title, the description, a theme colour (the panel colour), a canonical link, Open Graph tags and `twitter:card` `summary_large_image`, as trail does. Shared links need absolute addresses, so every URL in them is the Pages address, `package.json`'s `homepage`.
- The preview picture is `public/social-card.jpg`: the landing's last frame (the opening show held at its end, fireworks over the name sign), the scene alone without the interface, so nothing in it looks clickable. 1200 × 630, JPEG, under 300 KB.
- The build (`scripts/prerender.ts`) writes a JSON-LD `Person` into the head, built by `src/core/person.ts` from `PROFILE`, the current role and the homepage, so nothing is typed twice. It has the name, title, summary, location, employer and profile links, and no email address or phone number.
- `scripts/share-meta.test.ts` checks the tags against the content and `package.json`, and the picture's size and weight; `src/core/person.test.ts` checks the `Person`; the Pages test checks the built block.

## Consequences

- The picture is a still taken by hand from the GPU build. After a visible change to the landing it is retaken (`docs/development.md`); nothing fails when it falls behind.
- A change to the Pages address changes `homepage` and the tags in `index.html` together; the test fails if they differ.
