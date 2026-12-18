import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { PROFILE } from '../content/resume.ts';
import { formatRoute } from '../core/route.ts';
import { LAP_ORDER, entryRoute } from '../state/known.ts';
import { clock, show } from '../state/overture.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { setPreview } from '../state/preview.ts';
import { currentRoute } from '../state/route.ts';
import { waitToArrive } from './arrive.ts';
import { Dock } from './Dock.tsx';

/** The current role: the last lap (most recent first). */
const CURRENT = LAP_ORDER.at(-1);

/**
 * The current role's titles besides the one the card already gives (`PROFILE.title`), so that
 * title is said once: "Senior Software Engineer, Development Lead and AI Guild Lead" leaves
 * "Development Lead and AI Guild Lead".
 */
const OTHER_TITLES = (() => {
  const role = CURRENT?.role ?? '';
  const lead = `${PROFILE.title}, `;
  return role.startsWith(lead) ? role.slice(lead.length) : role;
})();

/** Whether the page opened on the landing with motion allowed: then the opening show plays. */
const SHOW_PLAYS = currentRoute().space === 'landing' && !prefersReducedMotion();

/** If the opening show has not started this long after the card appears, the scene has failed. */
const GIVE_UP_MS = 8000;

/**
 * Keeps the card hidden until the opening show raises it (`show.card`), then leaves it shown.
 * Writes the element's style each frame while the show plays, never React state. When no show
 * plays (reduced motion, a deep link, no scene) the card shows at once.
 */
function useArrival(waits: boolean) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    let started = false;
    let frame = 0;
    const set = (level: number) => {
      ref.current?.style.setProperty('opacity', String(level));
      ref.current?.style.setProperty('visibility', level > 0 ? '' : 'hidden');
    };
    if (!waits) return set(1);
    const mounted = performance.now();
    const tick = () => {
      started ||= clock.playing;
      if (clock.playing) set(show.card);
      else if (started || performance.now() - mounted > GIVE_UP_MS) return set(1);
      else set(0);
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [waits]);
  return ref;
}

/**
 * The landing's title card, over the resting frame on the grid: who this is (the name, the
 * title, and the current role's other titles, one press from that role in Career), and the four destinations (the dock, held by the card here). Bottom left on a
 * wide window, the lower third otherwise. While the opening show plays, it rises with the show;
 * coming back to the landing, it rises as the camera lands (`index.css`, `.arriving`).
 */
export function Landing() {
  // Coming back to the landing later, the show is over and the card shows at once.
  const ref = useArrival(SHOW_PLAYS && !show.done);
  // Coming back from a place or Drive, it rises as the camera's move back lands.
  const [wait] = useState(() => waitToArrive('landing'));
  // Leaving the landing ends any preview.
  useEffect(() => () => setPreview(null), []);
  return (
    <section
      ref={ref}
      className={wait === null ? 'landing-card' : 'landing-card arriving'}
      style={wait === null ? undefined : ({ '--arrive-delay': `${wait}s` } as CSSProperties)}
      aria-label="Introduction"
    >
      <p className="landing-name" aria-hidden>
        {PROFILE.name}
      </p>
      <p className="landing-title" aria-hidden>
        {PROFILE.title}
      </p>
      {CURRENT && (
        <a
          className="landing-now"
          href={formatRoute(entryRoute('career'))}
          onPointerEnter={() => setPreview('career')}
          onPointerLeave={() => setPreview(null)}
          onFocus={() => setPreview('career')}
          onBlur={() => setPreview(null)}
        >
          <span>
            {OTHER_TITLES}, {CURRENT.organisation}
          </span>
        </a>
      )}
      <Dock />
    </section>
  );
}
