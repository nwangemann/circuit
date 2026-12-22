import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy } from './csp.ts';

const parse = (policy: string) =>
  new Map(
    policy.split('; ').map((d) => {
      const [name, ...values] = d.split(' ');
      return [name!, values];
    }),
  );

describe('contentSecurityPolicy', () => {
  it('allows only this origin, and inline code only by hash', () => {
    const p = parse(contentSecurityPolicy({ scripts: ['abc='], styleAttributes: ['def='] }));
    expect(p.get('default-src')).toEqual(["'self'"]);
    expect(p.get('script-src')).toEqual(["'self'", "'sha256-abc='"]);
    expect(p.get('style-src')).toEqual(["'self'", "'unsafe-hashes'", "'sha256-def='"]);
    expect(p.get('object-src')).toEqual(["'none'"]);
    expect(p.get('base-uri')).toEqual(["'self'"]);
  });

  it('never allows inline code wholesale, eval, or other hosts', () => {
    const text = contentSecurityPolicy({ scripts: ['a='], styleAttributes: ['b='] });
    expect(text).not.toMatch(/'unsafe-inline'|'unsafe-eval'|\*|https?:|data:|blob:/);
  });

  it("asks for 'unsafe-hashes' only when there are style attributes to name", () => {
    const p = parse(contentSecurityPolicy({ scripts: ['a='], styleAttributes: [] }));
    expect(p.get('style-src')).toEqual(["'self'"]);
  });

  it('names the stylesheet the build put in the page by its hash', () => {
    const p = parse(contentSecurityPolicy({ scripts: [], styleAttributes: [], styles: ['s='] }));
    expect(p.get('style-src')).toEqual(["'self'", "'sha256-s='"]);
  });

  it('leaves out what a meta policy ignores', () => {
    const text = contentSecurityPolicy({ scripts: [], styleAttributes: [] });
    expect(text).not.toMatch(/frame-ancestors|report-uri|sandbox/);
  });
});
