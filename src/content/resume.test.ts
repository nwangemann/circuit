import { describe, expect, it } from 'vitest';
import { CAREER, PROFILE, SKILLS, formatMonth, formatRange } from './resume.ts';

describe('career', () => {
  it('has unique, link-safe ids', () => {
    const ids = CAREER.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
  });

  it('is in order of start date, oldest first', () => {
    const starts = CAREER.map((s) => s.start);
    expect(starts).toEqual(starts.toSorted());
  });

  it('has valid months, and only the last stop is current', () => {
    for (const s of CAREER) {
      expect(s.start).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/);
      if (s.end) expect(s.end >= s.start).toBe(true);
    }
    expect(CAREER.filter((s) => s.end === null)).toEqual([CAREER.at(-1)]);
  });

  it('never steps back: stage rises by one per stop and floors never shrink', () => {
    CAREER.forEach((s, i) => expect(s.stage).toBe(i));
    for (let i = 1; i < CAREER.length; i++) {
      expect(CAREER[i]!.floors).toBeGreaterThanOrEqual(CAREER[i - 1]!.floors);
    }
  });

  it('gives every stop something to show', () => {
    for (const s of CAREER) {
      expect(s.highlights.length).toBeGreaterThan(0);
      expect(s.milestones.length).toBeGreaterThan(0);
      for (const m of s.milestones) expect(m.label.length).toBeLessThanOrEqual(24);
    }
  });
});

describe('profile and skills', () => {
  it('links only to public profiles: no email address and no phone number', () => {
    for (const l of PROFILE.links)
      expect(l.href).toMatch(/^https:\/\/(github\.com|www\.linkedin\.com)\//);
    expect(JSON.stringify(PROFILE)).not.toMatch(/@|mailto:/);
    expect(JSON.stringify(PROFILE)).not.toMatch(/\(\d{3}\)|\d{3}-\d{4}/);
  });

  it('publishes no traffic or revenue figures', () => {
    const all = JSON.stringify([PROFILE, CAREER]);
    expect(all).not.toMatch(/\$\s?\d|250,000|page views/i);
  });

  it('has no empty skill group', () => {
    for (const g of SKILLS) expect(g.skills.length).toBeGreaterThan(0);
  });
});

describe('dates', () => {
  it('formats months and ranges', () => {
    expect(formatMonth('2024-01')).toBe('Jan 2024');
    expect(formatRange({ start: '2021-10', end: '2022-07' })).toBe('Oct 2021 – Jul 2022');
    expect(formatRange({ start: '2024-01', end: null })).toBe('Jan 2024 – Present');
    expect(formatRange({ start: '2012-09', end: '2020-04', startOnly: true })).toBe('Sep 2012');
  });
});
