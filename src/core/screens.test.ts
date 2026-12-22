import { describe, expect, it } from 'vitest';
import { PROJECTS } from '../content/projects.ts';
import { CAREER, PROFILE, SKILLS, formatRange } from '../content/resume.ts';
import { DRIVE } from './route.ts';
import { SKILLS_SHOWN, lapChart, screensFor, type ScreenSource } from './screens.ts';

/** The stops as the scene gives them to the screens: in lap order, the current role last. */
const VISIT = CAREER;
const NOW = CAREER.at(-1)!;

const source: ScreenSource = {
  title: PROFILE.title,
  stops: VISIT.map((s) => ({
    id: s.id,
    role: s.role,
    organization: s.organization,
    start: s.start,
    range: formatRange(s),
  })),
  span: formatRange({ start: CAREER[0]!.start, end: CAREER.at(-1)!.end }),
  skills: SKILLS.flatMap((g) => g.skills),
  projects: PROJECTS,
};

describe('screensFor', () => {
  it('shows the title on the center screen in Drive, with every lamp and marker lit', () => {
    const s = screensFor(DRIVE, source);
    // The title, and the current role's organization and dates under it.
    expect(s.center).toEqual([PROFILE.title, `${NOW.organization} · ${formatRange(NOW)}`]);
    expect(NOW.end).toBeNull();
    expect(s.lamps).toBe(7);
    expect(s.laps.lit.every(Boolean)).toBe(true);
    expect(s.career.ticks.map((t) => t.year)).toEqual(VISIT.map((c) => c.start.slice(0, 4)));
    expect(s.projects.titles.map((t) => t.text)).toEqual(PROJECTS.map((p) => p.title));
    expect(s.projects.titles.every((t) => t.lit)).toBe(true);
  });

  it('names the lap, the organization and the years at a stop, and lights up to it', () => {
    VISIT.forEach((stop, i) => {
      const s = screensFor({ space: 'career', stop: stop.id }, source);
      expect(s.center).toEqual([`Lap ${i + 1} of 7`, stop.organization, formatRange(stop)]);
      expect(s.lamps).toBe(i + 1);
      expect(s.laps.lit.filter(Boolean)).toHaveLength(i + 1);
      expect(s.career.ticks.filter((t) => t.lit)).toHaveLength(i + 1);
    });
  });

  it('moves the skills on one at a time and wraps round', () => {
    const all = source.skills;
    expect(screensFor(DRIVE, source, 0).skills.names).toEqual(all.slice(0, SKILLS_SHOWN));
    expect(screensFor(DRIVE, source, 1).skills.names[0]).toBe(all[1]);
    expect(screensFor(DRIVE, source, all.length).skills.names).toEqual(all.slice(0, SKILLS_SHOWN));
    expect(screensFor(DRIVE, source, all.length - 1).skills.names[1]).toBe(all[0]);
  });

  it('writes nothing that is not in the content', () => {
    const known = new Set<string>([
      PROFILE.title,
      source.span,
      'Career',
      'Skills',
      'Projects',
      ...source.skills,
      ...PROJECTS.map((p) => p.title),
      ...VISIT.flatMap((c, i) => [
        c.organization,
        formatRange(c),
        `${c.organization} · ${formatRange(c)}`,
        c.start.slice(0, 4),
        `Lap ${i + 1} of 7`,
      ]),
    ]);
    for (const route of [DRIVE, { space: 'career', stop: CAREER[3]!.id } as const]) {
      const s = screensFor(route, source, 3);
      const words = [
        ...s.center,
        s.career.heading,
        ...s.career.ticks.map((t) => t.year),
        s.skills.heading,
        ...s.skills.names,
        s.projects.heading,
        ...s.projects.titles.map((t) => t.text),
      ];
      for (const w of words) expect(known.has(w), w).toBe(true);
    }
  });
});

describe('lapChart', () => {
  const chart = lapChart(7);

  it('fits the outline and the markers in the unit square, centered', () => {
    const all = [...chart.outline, ...chart.markers];
    for (const v of all) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    const xs = chart.outline.filter((_, i) => i % 2 === 0);
    const ys = chart.outline.filter((_, i) => i % 2 === 1);
    // The longer side spans the whole square and the shorter is centered in it.
    const spanX = Math.max(...xs) - Math.min(...xs);
    const spanY = Math.max(...ys) - Math.min(...ys);
    expect(Math.max(spanX, spanY)).toBeGreaterThan(0.98);
    expect(Math.min(...xs) + Math.max(...xs)).toBeCloseTo(1, 1);
    expect(Math.min(...ys) + Math.max(...ys)).toBeCloseTo(1, 1);
  });
});
