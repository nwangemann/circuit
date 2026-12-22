import { describe, expect, it } from 'vitest';
import { CAREER, PROFILE } from '../content/resume.ts';
import { personLd, scriptJson } from './person.ts';

const HOME = 'https://example.github.io/circuit/';

describe('personLd', () => {
  it('describes the person from the resume content', () => {
    const ld = personLd(PROFILE, CAREER, HOME);
    expect(ld).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'Person',
      name: PROFILE.name,
      jobTitle: PROFILE.title,
      url: HOME,
      homeLocation: { '@type': 'Place', name: PROFILE.location },
    });
    expect(ld['sameAs']).toEqual(PROFILE.links.map((l) => l.href));
  });

  it('names the current role as the employer, and none when there is no current role', () => {
    const current = CAREER.findLast((s) => s.end === null)!;
    expect(personLd(PROFILE, CAREER, HOME)['worksFor']).toEqual({
      '@type': 'Organization',
      name: current.organization,
    });
    const ended = CAREER.map((s) => ({ ...s, end: s.end ?? ('2026-01' as const) }));
    expect(personLd(PROFILE, ended, HOME)).not.toHaveProperty('worksFor');
  });

  it('has no email address or phone number', () => {
    const text = JSON.stringify(personLd(PROFILE, CAREER, HOME));
    expect(text).not.toMatch(/@[a-z0-9-]+\.[a-z]|mailto:|tel:|telephone|email/i);
  });
});

describe('scriptJson', () => {
  it('cannot close its script element', () => {
    const text = scriptJson({ a: '</script><!--' });
    expect(text).not.toContain('<');
    expect(JSON.parse(text)).toEqual({ a: '</script><!--' });
  });
});
