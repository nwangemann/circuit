import { describe, expect, it } from 'vitest';
import { MAX_SCREENSHOTS, PROJECTS, PROJECT_SLOTS, toProjects } from './projects.ts';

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

  it('gives a project at most three screenshots, each described in words', () => {
    for (const p of PROJECTS) {
      expect(p.screenshots.length, p.name).toBeLessThanOrEqual(MAX_SCREENSHOTS);
      for (const s of p.screenshots) {
        expect(s.src, p.name).toMatch(
          new RegExp(`^screenshots/${p.name.replace('.', '\\.')}/[a-z0-9-]+\\.jpg$`),
        );
        expect(s.alt.length, s.src).toBeGreaterThan(20);
        expect(s.alt, s.src).not.toMatch(/screenshot|image of|picture of/i);
      }
      expect(new Set(p.screenshots.map((s) => s.src)).size).toBe(p.screenshots.length);
    }
    // Five of the six have pictures in their READMEs today.
    expect(PROJECTS.filter((p) => p.screenshots.length > 0).length).toBeGreaterThanOrEqual(5);
  });

  it('gives a repository with no entry no screenshots', () => {
    const [p] = toProjects([
      {
        name: 'no-pictures',
        description: 'Nothing to show yet',
        url: 'https://github.com/nwangemann/no-pictures',
        homepage: null,
        language: null,
        topics: [],
      },
    ]);
    expect(p!.screenshots).toEqual([]);
  });
});
