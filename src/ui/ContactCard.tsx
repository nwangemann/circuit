import { PROFILE } from '../content/resume.ts';
import type { Route } from '../core/route.ts';
import { Panel } from './Panel.tsx';

/** Contact: who this is and where to reach them. GitHub and LinkedIn only (ADR 6). */
export function ContactCard({ route }: { route: Route }) {
  return (
    <Panel route={route} label="Contact" eyebrow={PROFILE.location} heading={PROFILE.name}>
      <p className="panel-lead">{PROFILE.title}</p>
      <ul className="panel-contact">
        {PROFILE.links.map((link) => (
          <li key={link.id}>
            <span className="panel-muted">{link.label}</span>
            <a href={link.href} target="_blank" rel="noopener noreferrer">
              {link.text}
            </a>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
