import { missionFor } from '../../discovery/missions';
import type { Form } from '../../discovery/pilotForms';
import { delay, nextCase, type SkillRecord } from '../../discovery/progress';
import { missionIds, type MissionId, type CaseId } from '../../discovery/scenes';

export function milestone(r?: SkillRecord) {
  return r?.retained !== undefined
    ? 'Retained'
    : r?.applied !== undefined
      ? 'Applied'
      : r?.understood !== undefined
        ? 'Understood'
        : r?.discovered !== undefined
          ? 'Discovered'
          : 'New';
}

export function SkillMap({
  records,
  start,
  onForm,
}: {
  onForm?: (form: Form) => void;
  records: SkillRecord[];
  start: (id: MissionId, variant: CaseId) => void;
}) {
  return (
    <div className="ex-map">
      {missionIds.map((id) => {
        const r = records.find((item) => item.missionId === id);
        const variant = r ? nextCase(r, Date.now()) : 'guided';
        return (
          <article key={id}>
            <small>
              {id} · {milestone(r)}
            </small>
            <h2>{missionFor(id).title}</h2>
            {r?.applied !== undefined && !r.retained && variant !== 'review' && (
              <p>Review from {new Date(r.applied + delay).toLocaleDateString()}</p>
            )}
            <div className="ex-row">
              <button onClick={() => start(id, 'guided')}>
                {r?.understood ? 'Revisit' : 'Start'} {id}
              </button>
              {variant !== 'guided' && (
                <button className="ex-main" onClick={() => start(id, variant)}>
                  {variant === 'review' ? 'Review' : 'Practice'} {id}
                </button>
              )}
            </div>
          </article>
        );
      })}
      {onForm && (
        <details>
          <summary>Facilitator forms</summary>
          <div className="ex-row">
            {(['A', 'B', 'C'] as const).map((f) => (
              <button key={f} onClick={() => onForm(f)}>
                Form {f}
              </button>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
