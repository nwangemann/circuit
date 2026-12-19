/** Each hash as a CSP source expression. */
const quoted = (list: readonly string[]) => list.map((h) => `'sha256-${h}'`);

/**
 * The page's Content Security Policy (ADR 18). Everything comes from the site's own origin; the
 * only inline code allowed is what the build itself wrote, named by hash: the inline script in
 * `index.html` and the style attributes in the prerendered resume. Hashes are base64 SHA-256,
 * computed by the build (`scripts/prerender.ts`).
 *
 * Delivered as a `<meta http-equiv>` element, because GitHub Pages sets no headers; so
 * `frame-ancestors`, `report-uri` and `sandbox`, which a meta policy ignores, are left out.
 */
export function contentSecurityPolicy(hashes: {
  scripts: readonly string[];
  styleAttributes: readonly string[];
}): string {
  const styleAttrs = hashes.styleAttributes.length
    ? ["'unsafe-hashes'", ...quoted(hashes.styleAttributes)]
    : [];
  return [
    "default-src 'self'",
    ["script-src 'self'", ...quoted(hashes.scripts)].join(' '),
    ["style-src 'self'", ...styleAttrs].join(' '),
    "img-src 'self'",
    "connect-src 'self'",
    "font-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}
