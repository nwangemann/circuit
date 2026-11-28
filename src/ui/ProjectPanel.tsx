import { PROJECTS } from '../content/projects.ts';
import { formatRoute, type Route } from '../core/route.ts';
import { KeyCap } from './KeyCap.tsx';
import { Panel } from './Panel.tsx';
import { Screenshots } from './Screenshots.tsx';

/**
 * One project: what it is, the screenshots from its README where it has any, its tags, and the
 * links to its repository and live page.
 */
export function ProjectPanel({ route, index }: { route: Route; index: number }) {
  const project = PROJECTS[index];
  if (!project) return null;
  return (
    <Panel
      route={route}
      label="Project"
      eyebrow={`Bay ${index + 1} of ${PROJECTS.length}`}
      heading={project.title}
    >
      <p>{project.description}</p>
      <Screenshots title={project.title} shots={project.screenshots} />
      {project.tags.length > 0 && (
        <ul className="panel-tags" aria-label="Tags">
          {project.tags.map((tag) => (
            <li key={tag}>{tag}</li>
          ))}
        </ul>
      )}
      <p className="panel-links">
        <a
          href={project.url}
          target="_blank"
          rel="noopener noreferrer"
          data-link-key="0"
          aria-keyshortcuts="O"
        >
          Repository <KeyCap>O</KeyCap>
        </a>
        {project.homepage && (
          <a
            href={project.homepage}
            target="_blank"
            rel="noopener noreferrer"
            data-link-key="1"
            aria-keyshortcuts="L"
          >
            Live page <KeyCap>L</KeyCap>
          </a>
        )}
      </p>
    </Panel>
  );
}

/** The projects overview: the six pinned repositories as links to their bays. */
export function ProjectList({ route }: { route: Route }) {
  return (
    <Panel route={route} label="Projects" eyebrow={`${PROJECTS.length} bays`} heading="Projects">
      <ol className="panel-list">
        {PROJECTS.map((project) => (
          <li key={project.name}>
            <a href={formatRoute({ space: 'projects', project: project.name })}>
              <span className="panel-list-title">{project.title}</span>
              <span className="panel-muted">{project.description}</span>
            </a>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
