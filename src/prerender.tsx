import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { App } from './App.tsx';
import { CAREER, PROFILE } from './content/resume.ts';
import { personLd, scriptJson } from './core/person.ts';

/**
 * The app's first render as markup, for `scripts/prerender.ts` to put in `index.html`. It is
 * the same tree `src/main.tsx` hydrates, so the two must stay in step: both wrap `<App />` in
 * `StrictMode` and nothing else.
 */
export function renderApp(): string {
  return renderToString(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

/** The schema.org `Person` for `index.html`'s JSON-LD block, as script-safe JSON. */
export function renderPersonLd(homepage: string): string {
  return scriptJson(personLd(PROFILE, CAREER, homepage));
}
