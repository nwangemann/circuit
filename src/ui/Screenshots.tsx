import type { Screenshot } from '../content/types.ts';

/**
 * A project's screenshots: a strip that scrolls sideways inside the panel, by touch, wheel or
 * the arrow keys once a picture has focus. Each picture is a link to itself at full size, named
 * by its description. The pictures are files in `public/` (ADR 8), copied from trail with the content; nothing is requested until
 * a panel with pictures is open, and each has its size set, so the text below never jumps.
 */
export function Screenshots({ title, shots }: { title: string; shots: readonly Screenshot[] }) {
  if (shots.length === 0) return null;
  return (
    <section className="shots" aria-label={`Screenshots of ${title}`}>
      <h3>Screenshots</h3>
      <ul>
        {shots.map((shot) => {
          const url = `${import.meta.env.BASE_URL}${shot.src}`;
          return (
            <li key={shot.src}>
              <a href={url} target="_blank" rel="noopener noreferrer">
                <img
                  src={url}
                  alt={shot.alt}
                  width={shot.width}
                  height={shot.height}
                  loading="lazy"
                  decoding="async"
                />
                <span className="visually-hidden"> (opens at full size in a new tab)</span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
