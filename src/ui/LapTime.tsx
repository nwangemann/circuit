import { useEffect, useRef } from 'react';
import { formatLap } from '../core/lap.ts';
import { lap } from '../state/lap.ts';

/** How often the display is rewritten, milliseconds. */
const EVERY_MS = 100;

/**
 * The lap time, under the mini-map while driving: the lap in hand, and the best of this visit
 * once there is one. It appears when the car first crosses the start line. The text is written
 * ten times a second straight from the timer's state (`state/lap.ts`); no React state changes
 * while it runs.
 */
export function LapTime() {
  const box = useRef<HTMLDivElement>(null);
  const current = useRef<HTMLSpanElement>(null);
  const best = useRef<HTMLSpanElement>(null);
  const bestRow = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const write = () => {
      if (!box.current || !current.current || !best.current || !bestRow.current) return;
      box.current.hidden = !lap.running && lap.laps === 0;
      current.current.textContent = lap.running ? formatLap(lap.current, true) : '–';
      bestRow.current.hidden = lap.best === 0;
      best.current.textContent = formatLap(lap.best);
    };
    write();
    const timer = window.setInterval(write, EVERY_MS);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div ref={box} className="lap-time" role="timer" aria-live="off" aria-label="Lap time" hidden>
      <p>
        <span className="lap-time-label">Lap</span> <span ref={current} />
      </p>
      <p ref={bestRow} hidden>
        <span className="lap-time-label">Best</span> <span ref={best} />
      </p>
    </div>
  );
}
