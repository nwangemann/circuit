import type { Route, Space } from './route.ts';

/** What the status line needs to name a stop or a project. */
export interface RouteNames {
  /** Career stops, oldest first, as in `CAREER`. */
  stops: readonly { id: string; role: string; organisation: string }[];
  /** Projects in gallery order, as in `PROJECTS`. */
  projects: readonly { name: string; title: string }[];
}

/** The name of each space, as the dock and the status line show it. */
export const SPACE_LABELS: Record<Space, string> = {
  drive: 'Drive',
  career: 'Career',
  projects: 'Projects',
  contact: 'Contact',
};

/**
 * One plain sentence for where the visitor is, announced by the status line after each move,
 * for example "Career: Software Engineer at Extra Space Storage, stop 6 of 7".
 */
export function describeRoute(route: Route, names: RouteNames): string {
  switch (route.space) {
    case 'landing':
      return 'Start: the car on the starting grid';
    case 'drive':
      return 'Drive: driving on the circuit';
    case 'contact':
      return 'Contact: the control tower';
    case 'career': {
      const count = names.stops.length;
      const at = route.stop ? names.stops.findIndex((s) => s.id === route.stop) : -1;
      const stop = names.stops[at];
      if (!stop) return `Career: all ${count} stops`;
      return `Career: ${stop.role} at ${stop.organisation}, stop ${at + 1} of ${count}`;
    }
    case 'projects': {
      const count = names.projects.length;
      const at = route.project ? names.projects.findIndex((p) => p.name === route.project) : -1;
      const project = names.projects[at];
      if (!project) return `Projects: all ${count} projects`;
      return `Projects: ${project.title}, project ${at + 1} of ${count}`;
    }
  }
}

/**
 * What the place button says for the place a box opens: "Open Career", or "Open " and the
 * project's title for a bay.
 */
export function openLabel(route: Route, names: RouteNames): string {
  if (route.space === 'projects' && route.project) {
    const project = names.projects.find((p) => p.name === route.project);
    if (project) return `Open ${project.title}`;
  }
  if (route.space === 'landing') return 'Open the start';
  return `Open ${SPACE_LABELS[route.space]}`;
}
