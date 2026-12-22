import { useEffect, useRef } from 'react';
import { SPACE_LABELS } from '../core/describe.ts';
import { formatRoute } from '../core/route.ts';
import { trackOutline } from '../core/track.ts';
import { MAP_VIEW_BOX, lapMarkers, placeMarkers } from '../core/trackMap.ts';
import { AI_LIVERIES } from '../core/livery.ts';
import { carPose } from '../state/carPose.ts';
import { LAP_ORDER, entryRoute } from '../state/known.ts';
import { OTHERS_MAX, otherBodies, otherPoses } from '../state/otherCars.ts';

const OUTLINE = trackOutline();
const LAPS = lapMarkers(LAP_ORDER.length);
const PLACES = placeMarkers();

/**
 * The lap chart: the circuit's outline with one marker per career stop, in lap order: lap 1,
 * the first marker after the start line, is the first role, and the last is the current one. Each
 * marker is a link to its stop, named "Lap 3: role, organization"; the stops up to `reached`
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
            aria-label={`Lap ${i + 1}: ${stop.role}, ${stop.organization}`}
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
 * The mini-map while driving: the outline, the three places as links, the car as a dot, and each
 * AI car in the scene as a smaller dot. The dots follow the poses in their own animation-frame
 * loop, by setting attributes: no React state changes while the cars move.
 */
export function MiniMap() {
  const dot = useRef<SVGCircleElement>(null);
  const others = useRef<(SVGCircleElement | null)[]>([]);
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      dot.current?.setAttribute(
        'transform',
        `translate(${carPose.x.toFixed(1)} ${carPose.z.toFixed(1)})`,
      );
      for (let i = 0; i < OTHERS_MAX; i++) {
        const other = others.current[i];
        if (!other) continue;
        const pose = otherPoses[i]!;
        other.style.display = otherBodies[i]!.on ? '' : 'none';
        other.setAttribute('transform', `translate(${pose.x.toFixed(1)} ${pose.z.toFixed(1)})`);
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
        {otherPoses.map((_, i) => (
          <circle
            key={i}
            ref={(el) => {
              others.current[i] = el;
            }}
            className="track-map-other"
            r={5}
            fill={AI_LIVERIES[i]!.body}
            style={{ display: 'none' }}
            aria-hidden="true"
          />
        ))}
        <circle ref={dot} className="track-map-car" r={6} aria-hidden="true" />
      </svg>
    </nav>
  );
}
