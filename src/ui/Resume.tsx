import { CAREER, PROFILE, SKILLS, formatRange } from '../content/resume.ts';

/**
 * The resume as a plain, accessible page. It is what paints first, what screen readers and
 * search engines read, and what is shown when the 3D scene cannot run. It reads the same
 * content modules as the scene, so the two never disagree. It lists the career, skills and
 * contact; the projects are shown only in the scene. Section ids match the routes
 * (`#/career` ↔ `id="career"`).
 *
 * Its first screen is a poster: the name, title and summary at the foot of a window-high band,
 * over the picture of the circuit the build draws into the page behind it (`scripts/poster.ts`,
 * `.poster-art`), which is the scene's own first frame in outline. The navigation is fixed to
 * the top of that band, so the print button arriving later moves nothing. The rest of the
 * resume follows below.
 *
 * `sceneLink` offers the way back to the 3D view; it is off when the scene could not run.
 * `printButton` offers "Print or save as PDF"; it is off until the page's script runs, since
 * it needs one. Printing gives the resume in black on white (`@media print` in `index.css`).
 */
export function Resume({
  sceneLink = true,
  printButton = false,
}: {
  sceneLink?: boolean;
  printButton?: boolean;
}) {
  // Latest first: the usual order for a written resume. The scene walks oldest to latest.
  const stops = CAREER.toReversed();
  return (
    <main className="resume">
      <div className="poster">
        <nav className="resume-nav" aria-label="On this page">
          <a href="#career">Career</a>
          <a href="#skills">Skills</a>
          <a href="#contact">Contact</a>
          {printButton && (
            <button type="button" className="print-button" onClick={() => window.print()}>
              Print or save as PDF
            </button>
          )}
          {sceneLink && (
            <a className="scene-link" href="./">
              3D view
            </a>
          )}
        </nav>
        <header>
          <h1>{PROFILE.name}</h1>
          <p className="title">
            {PROFILE.title} · {PROFILE.location}
          </p>
          <p>{PROFILE.summary}</p>
        </header>
        <a className="more" href="#career">
          The resume
        </a>
      </div>
      <ul className="facts">
        {PROFILE.facts.map((f) => (
          <li key={f.label}>
            <strong>{f.value}</strong> {f.label}
          </li>
        ))}
      </ul>

      <section id="career" aria-labelledby="career-heading">
        <h2 id="career-heading">Career</h2>
        <ol className="stops">
          {stops.map((s) => (
            <li key={s.id} id={`career-${s.id}`}>
              <h3>{s.role}</h3>
              <p className="meta">
                {s.organization} · {s.location} · {formatRange(s)}
              </p>
              <p className="growth">{s.growth}</p>
              <ul>
                {s.highlights.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </section>

      <section id="skills" aria-labelledby="skills-heading">
        <h2 id="skills-heading">Skills</h2>
        <dl className="skills">
          {SKILLS.map((g) => (
            <div key={g.name}>
              <dt>{g.name}</dt>
              <dd>{g.skills.join(', ')}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="contact" aria-labelledby="contact-heading">
        <h2 id="contact-heading">Contact</h2>
        <ul className="contact">
          {PROFILE.links.map((l) => (
            <li key={l.id}>
              {l.label}: <a href={l.href}>{l.text}</a>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
