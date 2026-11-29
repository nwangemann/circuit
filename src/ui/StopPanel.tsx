import { PROFILE, formatRange } from '../content/resume.ts';
import { VISIT_ORDER } from '../state/known.ts';
import { formatRoute, type Route } from '../core/route.ts';
import { Panel } from './Panel.tsx';
import { LapChart } from './TrackMap.tsx';

/**
 * One career stop: the lap, the role, where and when, and what was done and learned there. Laps
 * are counted in the order of the visit: lap 1 is the current role, and Next goes back in time.
 */
export function StopPanel({ route, index }: { route: Route; index: number }) {
  const stop = VISIT_ORDER[index];
  if (!stop) return null;
  return (
    <Panel
      route={route}
      label="Career stop"
      eyebrow={`Lap ${index + 1} of ${VISIT_ORDER.length}`}
      heading={stop.role}
    >
      <p className="panel-lead">
        {stop.organisation}
        <span className="panel-muted"> · {stop.location}</span>
      </p>
      <p className="panel-muted">{formatRange(stop)}</p>
      <LapChart reached={index} />
      <p>{stop.summary}</p>
      <p className="panel-growth">{stop.growth}</p>
      {stop.highlights.length > 0 && (
        <ul>
          {stop.highlights.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
      )}
      {stop.milestones.length > 0 && (
        <dl className="panel-milestones">
          {stop.milestones.map((m) => (
            <div key={m.label}>
              <dt>{m.label}</dt>
              <dd>{m.detail}</dd>
            </div>
          ))}
        </dl>
      )}
      {stop.skills.length > 0 && (
        <ul className="panel-tags" aria-label="Skills">
          {stop.skills.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/**
 * The career overview: the summary and the headline facts, then the seven stops as links, the
 * current role first, each a lap.
 */
export function CareerPanel({ route }: { route: Route }) {
  return (
    <Panel route={route} label="Career" eyebrow={`${VISIT_ORDER.length} laps`} heading="Career">
      <p className="panel-lead">{PROFILE.summary}</p>
      {/* A line of short facts, not a list: the stops below are the panel's one list. */}
      <p className="career-facts">
        {PROFILE.facts.map((f) => (
          <span key={f.label}>
            <strong>{f.value}</strong> {f.label}
          </span>
        ))}
      </p>
      <LapChart reached={-1} large />
      <ol className="panel-list">
        {VISIT_ORDER.map((stop, i) => (
          <li key={stop.id}>
            <a href={formatRoute({ space: 'career', stop: stop.id })}>
              <span className="panel-list-eyebrow">Lap {i + 1}</span>
              <span className="panel-list-title">{stop.role}</span>
              <span className="panel-muted">
                {stop.organisation} · {formatRange(stop)}
              </span>
            </a>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
