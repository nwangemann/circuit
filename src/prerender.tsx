import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { App } from './App.tsx';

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
