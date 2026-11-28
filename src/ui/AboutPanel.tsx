import { useRef } from 'react';
import { ABOUT } from './about.ts';

/**
 * The "About" button and the panel it opens, for other engineers: the stack, how the scene is
 * made, and what the page does not do. A native modal dialog, so focus stays inside it, Escape
 * closes it and focus returns to the button. Copied from trail, with this site's text
 * (`about.ts`).
 */
export function AboutPanel() {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  // Opens at the top with focus on the heading: left alone, the browser focuses the Close
  // button, which on a short window scrolls the text out of view.
  const open = () => {
    dialog.current?.showModal();
    heading.current?.focus();
    dialog.current?.scrollTo(0, 0);
  };
  return (
    <>
      <button type="button" className="about-button" onClick={open}>
        About
      </button>
      <dialog ref={dialog} className="about" aria-labelledby="about-title">
        <h2 id="about-title" ref={heading} tabIndex={-1}>
          {ABOUT.title}
        </h2>
        <p>{ABOUT.intro}</p>
        <h3>Built with</h3>
        <ul className="panel-tags">
          {ABOUT.stack.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
        <h3>How it is made</h3>
        <ul>
          {ABOUT.points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
        {ABOUT.measured.length > 0 && (
          <>
            <h3>Measured</h3>
            <dl className="about-measured">
              {ABOUT.measured.map((m) => (
                <div key={m.label}>
                  <dt>{m.label}</dt>
                  <dd>{m.value}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
        {ABOUT.links.length > 0 && (
          <p className="panel-links">
            {ABOUT.links.map((link) => (
              <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer">
                {link.label}
              </a>
            ))}
          </p>
        )}
        <form method="dialog">
          <button type="submit">Close</button>
        </form>
      </dialog>
    </>
  );
}
