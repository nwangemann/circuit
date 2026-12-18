import { useEffect, useRef } from 'react';
import { SPACE_LABELS } from '../core/describe.ts';
import { formatRoute } from '../core/route.ts';
import { trackOutline } from '../core/track.ts';
import { MAP_VIEW_BOX, lapMarkers, placeMarkers } from '../core/trackMap.ts';
import { PALETTE } from '../core/palette.ts';
import { carPose } from '../state/carPose.ts';
import { LAP_ORDER, entryRoute } from '../state/known.ts';
import { otherBody, otherPose } from '../state/otherCar.ts';

const OUTLINE = trackOutline();
const LAPS = lapMarkers(LAP_ORDER.length);
const PLACES = placeMarkers();

/**
 * The lap chart: the circuit's outline with one marker per career stop, in lap order: lap 1,
 * the first marker after the start line, is the first role, and the last is the current one. Each
 * marker is a link to its stop, named "Lap 3: role, organisation"; the stops up to `reached`
 * are filled and the open one is larger. With `reached` −1 (the overview) all are filled.
 */
export function LapChart({ reached, large = false }: { reached: number; large?: boolean }) {
  return (
    <svg
      className={large ? 'track-map lap-chart large' : 'track-map lap-chart'}
      viewBox={MAP_VIEW_BOX}
      role="group"
      aria-label="Lap chart: the career, one marker a stop"
    >
      <path className="track-map-line" d={OUTLINE} />
      {LAP_ORDER.map((stop, i) => {
        const at = LAPS[i]!;
        const lit = reached < 0 || i <= reached;
        const state = i === reached ? 'current' : lit ? 'reached' : 'ahead';
        return (
          <a
            key={stop.id}
            href={formatRoute({ space: 'career', stop: stop.id })}
            aria-label={`Lap ${i + 1}: ${stop.role}, ${stop.organisation}`}
            aria-current={i === reached ? 'page' : undefined}
          >
            {/* A larger clear circle, so the marker is easy to hit. */}
            <circle className="track-map-hit" cx={at.x} cy={at.z} r={14} />
            <circle className={`track-map-lap ${state}`} cx={at.x} cy={at.z} r={6} />
            <text className="track-map-number" x={at.x} y={at.z - 10}>
              {i + 1}
            </text>
          </a>
        );
      })}
    </svg>
  );
}

/**
 * The mini-map while driving: the outline, the three places as links, and the car as a dot, and the other car as a second dot when it is in the scene. The
 * dot follows `carPose` in its own animation-frame loop, by setting one attribute: no React
 * state changes while the car moves.
 */
export function MiniMap() {
  const dot = useRef<SVGCircleElement>(null);
  const other = useRef<SVGCircleElement>(null);
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      dot.current?.setAttribute(
        'transform',
        `translate(${carPose.x.toFixed(1)} ${carPose.z.toFixed(1)})`,
      );
      const second = other.current;
      if (second) {
        second.style.display = otherBody.on ? '' : 'none';
        second.setAttribute(
          'transform',
          `translate(${otherPose.x.toFixed(1)} ${otherPose.z.toFixed(1)})`,
        );
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <nav className="mini-map" aria-label="Map">
      <svg className="track-map" viewBox={MAP_VIEW_BOX}>
        <path className="track-map-line" d={OUTLINE} />
        {PLACES.map((place) => (
          <a
            key={place.space}
            href={formatRoute(entryRoute(place.space))}
            aria-label={SPACE_LABELS[place.space]}
          >
            <circle className="track-map-hit" cx={place.x} cy={place.z} r={16} />
            <rect
              className="track-map-place"
              x={place.x - 6}
              y={place.z - 6}
              width={12}
              height={12}
              rx={3}
            />
          </a>
        ))}
        <circle
          ref={other}
          className="track-map-other"
          r={5}
          fill={PALETTE.otherLivery}
          style={{ display: 'none' }}
          aria-hidden="true"
        />
        <circle ref={dot} className="track-map-car" r={6} aria-hidden="true" />
      </svg>
    </nav>
  );
}
