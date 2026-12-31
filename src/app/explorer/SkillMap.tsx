import { missionFor } from '../../discovery/missions';
import type { Form } from '../../discovery/pilotForms';
import { dueAt, nextCase, type SkillRecord } from '../../discovery/progress';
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
  const now = Date.now();
  const worlds = ['My first network', 'Discover the internet', 'Address detective', 'The traveling message'];
  const skills = new Map(records.map((r) => [r.missionId, r]));
  const due = records.find((r) => nextCase(r, now) === 'review');
  const resume = due?.missionId ?? missionIds.find((id) => skills.get(id)?.understood === undefined);
  const completed = records.filter((r) => r.understood !== undefined).length;
  return (
    <div className="ex-map">
      <p>
        <strong>
          {completed} of {missionIds.length}
        </strong>{' '}
        missions understood
      </p>
      {resume && (
        <button className="ex-main ex-resume" onClick={() => start(resume, due ? 'review' : 'guided')}>
          {due ? 'Review now' : 'Continue'} · {resume} · {missionFor(resume).title}
        </button>
      )}
      {worlds.map((title, i) => {
        const ids = missionIds.slice(i * 5, i * 5 + 5);
        const count = ids.filter((id) => skills.get(id)?.understood !== undefined).length;
        return (
          <section key={title} className="ex-world">
            <small>
              World {i + 1} · {count} of {ids.length}
            </small>
            <h2>{title}</h2>

            {ids.map((id) => {
              const r = skills.get(id);
              const review = r && dueAt(r);
              const variant = r ? nextCase(r, now) : 'guided';
              return (
                <article key={id}>
                  <small>
                    {id} · {milestone(r)}
                  </small>
                  <h3>{missionFor(id).title}</h3>
                  {review !== undefined && variant !== 'review' && (
                    <p>Review from {new Date(review).toLocaleDateString()}</p>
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
          </section>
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
