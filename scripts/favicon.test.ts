import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PROFILE } from '../src/content/resume.ts';
import { initials } from '../src/core/monogram.ts';

describe('the favicon', () => {
  it('shows the initials of the name in the resume', () => {
    const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
    expect(svg).toContain(`>${initials(PROFILE.name)}<`);
  });
});
