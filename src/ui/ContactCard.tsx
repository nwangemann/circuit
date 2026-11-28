import { PROFILE } from '../content/resume.ts';
import type { Route } from '../core/route.ts';
import { KeyCap } from './KeyCap.tsx';
import { Panel } from './Panel.tsx';

/** The key that opens each link: `O` the first, `L` the second (`core/keys.ts`). */
const LINK_KEYS = ['O', 'L'] as const;

/** The letters on a link's mark: two for GitHub, "in" for LinkedIn. */
const MARKS: Record<string, string> = { github: 'GH', linkedin: 'in' };

/**
 * Contact: who this is and the two ways to reach them, GitHub and LinkedIn only (ADR 6). Two
 * link buttons side by side, each with a mark, the service and its address, so both are in view
 * the moment the card opens at any window size, with nothing to scroll. Opened from the
 * keyboard, focus goes to the first link.
 */
export function ContactCard({ route }: { route: Route }) {
  return (
    <Panel route={route} label="Contact" eyebrow={PROFILE.location} heading={PROFILE.name} compact>
      <p className="panel-lead contact-title">{PROFILE.title}</p>
      <ul className="contact-links">
        {PROFILE.links.map((link, i) => (
          <li key={link.id}>
            <a
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${link.label}: ${link.text} (opens in a new tab)`}
              data-link-key={i < 2 ? i : undefined}
              aria-keyshortcuts={LINK_KEYS[i]}
            >
              <span className="contact-mark" aria-hidden="true">
                {MARKS[link.id] ?? link.label.slice(0, 2)}
              </span>
              <span className="contact-text">
                <span className="contact-label">
                  {link.label} {LINK_KEYS[i] && <KeyCap>{LINK_KEYS[i]}</KeyCap>}
                </span>
                {/* The address may break after a slash, not in the middle of a name. */}
                <span className="contact-address">
                  {link.text.split('/').map((part, k, parts) => (
                    <span key={part}>
                      {part}
                      {k < parts.length - 1 && (
                        <>
                          /<wbr />
                        </>
                      )}
                    </span>
                  ))}
                </span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
