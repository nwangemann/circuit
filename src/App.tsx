import { PROFILE } from './content/resume.ts';

export function App() {
  return (
    <main className="shell">
      <h1>{PROFILE.name}</h1>
      <p>{PROFILE.title}</p>
    </main>
  );
}
