import { describe, expect, it } from 'vitest';
import { SPACE_LABELS, describeRoute, openLabel, type RouteNames } from './describe.ts';
import { SPACES, spaceRoute } from './route.ts';

const names: RouteNames = {
  stops: [
    { id: 'origins', role: 'Student', organisation: 'A University' },
    { id: 'lead', role: 'Development Lead', organisation: 'A Company' },
  ],
  projects: [
    { name: 'solar', title: 'Solar' },
    { name: 'fore', title: 'Fore' },
    { name: 'raindrop', title: 'Raindrop' },
  ],
};

describe('describeRoute', () => {
  it('names a career stop with its place in the timeline', () => {
    expect(describeRoute({ space: 'career', stop: 'lead' }, names)).toBe(
      'Career: Development Lead at A Company, stop 2 of 2',
    );
    expect(describeRoute({ space: 'career', stop: 'origins' }, names)).toBe(
      'Career: Student at A University, stop 1 of 2',
    );
  });

  it('names a project with its place in the circle', () => {
    expect(describeRoute({ space: 'projects', project: 'fore' }, names)).toBe(
      'Projects: Fore, project 2 of 3',
    );
  });

  it('describes the overviews by how much they hold', () => {
    expect(describeRoute({ space: 'career', stop: null }, names)).toBe('Career: all 2 stops');
    expect(describeRoute({ space: 'projects', project: null }, names)).toBe(
      'Projects: all 3 projects',
    );
  });

  it('falls back to the overview for an id it does not know', () => {
    expect(describeRoute({ space: 'career', stop: 'nowhere' }, names)).toBe('Career: all 2 stops');
  });

  it('names Drive and contact', () => {
    expect(describeRoute({ space: 'drive' }, names)).toBe('Drive: driving on the circuit');
    expect(describeRoute({ space: 'contact' }, names)).toBe('Contact: the control tower');
  });

  it('starts each description with the dock label of its space', () => {
    for (const space of SPACES) {
      expect(describeRoute(spaceRoute(space), names).startsWith(SPACE_LABELS[space])).toBe(true);
    }
  });
});

describe('the landing', () => {
  it('is described as the start', () => {
    expect(describeRoute({ space: 'landing' }, names)).toBe('Start: the car on the starting grid');
    expect(openLabel({ space: 'landing' }, names)).toBe('Open the start');
  });
});

describe('openLabel', () => {
  it('names a space by its dock label', () => {
    expect(openLabel({ space: 'career', stop: null }, names)).toBe('Open Career');
    expect(openLabel({ space: 'projects', project: null }, names)).toBe('Open Projects');
    expect(openLabel({ space: 'contact' }, names)).toBe('Open Contact');
  });

  it('names a bay by its project title', () => {
    expect(openLabel({ space: 'projects', project: 'fore' }, names)).toBe('Open Fore');
    expect(openLabel({ space: 'projects', project: 'gone' }, names)).toBe('Open Projects');
  });
});
