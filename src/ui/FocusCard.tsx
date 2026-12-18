import { useSyncExternalStore } from 'react';
import { PROJECTS } from '../content/projects.ts';
import { currentFocus, subscribeFocus } from '../state/focus.ts';
import { go } from '../state/route.ts';
import { currentZoneRoute, subscribeZone } from '../state/zone.ts';
import { KeyCap } from './KeyCap.tsx';

/**
 * The project in focus while driving in the paddock: the bay whose slice the car is in
 * (`core/sectors.ts`). A compact, see-through card that names the project and says what the
 * keys do, without leaving driving: it never takes keyboard focus, the address stays `#/` and
 * the car keeps moving. `Enter` opens the project's full panel, unless the place button is
 * showing: then `Enter` is the button's, and the card's Details shows no key, so only one hint
 * names `Enter`. `O` and `L` open its links, which need that one deliberate key (or a click or
 * tap). It announces the project politely.
 */
export function FocusCard() {
  const focus = useSyncExternalStore(subscribeFocus, currentFocus);
  const project = PROJECTS[focus];
  // The place button takes Enter while it shows (`useKeys` opens its route first).
  const enterIsCard = useSyncExternalStore(subscribeZone, currentZoneRoute) === null;
  return (
    // The live region stays in the page, so a change of project is announced.
    <div className="focus-card-slot" aria-live="polite">
      {project && (
        <section className="focus-card" aria-label="Project in focus">
          <p className="panel-eyebrow">
            Bay {focus + 1} of {PROJECTS.length}
          </p>
          <p className="focus-card-title">{project.title}</p>
          <p className="focus-card-text">{project.description}</p>
          <p className="focus-card-actions">
            <button
              type="button"
              aria-keyshortcuts={enterIsCard ? 'Enter' : undefined}
              onClick={() => go({ space: 'projects', project: project.name })}
            >
              Details {enterIsCard && <KeyCap>Enter</KeyCap>}
            </button>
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
        </section>
      )}
    </div>
  );
}
