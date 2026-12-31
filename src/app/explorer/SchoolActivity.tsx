import { useState } from 'react';
import { buildSchoolActivity, type SchoolMissionId, type SchoolResult } from '../../discovery/school';
import type { CaseId } from '../../discovery/scenes';
import { TripPlayer } from './TripPlayer';
import './school.css';

interface SchoolActivityProps {
  id: SchoolMissionId;
  variant: CaseId;
  variation: number;
  onSolved: () => void;
  onAssist: () => Promise<void>;
  busy: boolean;
}

export function SchoolActivity({
  id,
  variant,
  variation,
  onSolved,
  busy,
}: SchoolActivityProps) {
  const [activity] = useState(() => buildSchoolActivity(id, variant, variation));
  const [observation, setObservation] = useState<SchoolResult>();
  const [testNumber, setTestNumber] = useState(0);
  const [repeated, setRepeated] = useState(0);
  const reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function act(key: string) {
    const next = activity.run(key);
    const sameOutcome = observation?.evidence.length === next.evidence.length &&
      observation.evidence.every((previous, i) =>
        previous.label === next.evidence[i].label && previous.detail === next.evidence[i].detail);
    setRepeated(sameOutcome && next.evidence.some((evidence) => !evidence.passed) ? repeated + 1 : 0);
    setObservation(next);
    setTestNumber((count) => count + 1);
  }

  const trip = observation?.evidence.find((item) => item.trip)?.trip;
  return (
    <section className="ex-school" aria-label="Network experiment">
      <p>{activity.task}</p>
      <ul className="ex-school-status" aria-label="Network setup">
        {activity.status().map((status) => <li key={status}>{status}</li>)}
      </ul>
      <div className="ex-school-controls">
        {activity.actions.map((action) => (
          <button type="button" key={action.id} disabled={busy} onClick={() => act(action.id)}>
            {action.label}
          </button>
        ))}
      </div>
      <div role="status" aria-atomic="true">
        {observation && (
          <ul className="ex-school-evidence" aria-label="Test results">
            {observation.evidence.map((evidence) => (
              <li key={evidence.label}>
                <strong>{evidence.label} · {evidence.passed ? 'Worked' : 'Needs a check'}</strong>
                <span>{evidence.detail}</span>
              </li>
            ))}
          </ul>
        )}
        {repeated > 0 && <p className="ex-note">That gave the same result. Change the setup or try a different check.</p>}
      </div>
      {trip && <TripPlayer key={testNumber} trip={trip} names={activity.names} reducedMotion={reducedMotion} />}
      {observation?.solved && (
        <button type="button" className="ex-main" disabled={busy} onClick={onSolved}>
          Explain what happened
        </button>
      )}
    </section>
  );
}
