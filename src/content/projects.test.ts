import { describe, expect, it } from 'vitest';
import { PROJECTS, PROJECT_SLOTS, toProjects } from './projects.ts';

describe('projects', () => {
  it('fills no more than the six wagons, with unique link-safe names', () => {
    expect(PROJECTS.length).toBeGreaterThan(0);
    expect(PROJECTS.length).toBeLessThanOrEqual(PROJECT_SLOTS);
    const names = PROJECTS.map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
    for (const n of names) expect(n).toMatch(/^[A-Za-z0-9._-]+$/);
  });

  it('links every project to its repository over https', () => {
    for (const p of PROJECTS) {
      expect(p.url).toMatch(/^https:\/\/github\.com\//);
      if (p.homepage) expect(p.homepage).toMatch(/^https:\/\//);
      expect(p.tags.length).toBeLessThanOrEqual(4);
    }
  });

  it('gives a newly pinned repository the generic model and tags from its metadata', () => {
    const [p] = toProjects([
      {
        name: 'brand-new',
        description: 'Something new',
        url: 'https://github.com/nwangemann/brand-new',
        homepage: null,
        language: 'Rust',
        topics: ['cli', 'a', 'b', 'c'],
      },
    ]);
    expect(p).toMatchObject({
      title: 'brand-new',
      diorama: 'generic',
      tags: ['Rust', 'cli', 'a', 'b'],
    });
  });
});
