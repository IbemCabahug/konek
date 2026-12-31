import { useState } from 'react';
import type { Investigation, Report } from '../../discovery/investigation';
import { TripPlayer } from './TripPlayer';

interface Props {
  build: () => Investigation;
  hints: number;
  reduced: boolean;
  reviewing: boolean;
  onSolved: () => void;
  onRejected: () => Promise<void>;
}
export function InvestigationActivity({ build, hints, reduced, reviewing, onSolved, onRejected }: Props) {
  const [task] = useState(build);
  const [report, setReport] = useState<Report>();
  const [rejected, setRejected] = useState<Record<string, string>>({});
  const [tries, setTries] = useState(0);
  const [replay, setReplay] = useState<number>();
  const guided = task.scene.variant === 'guided';
  const solved = report && task.accept(report);
  const records = task.history?.() ?? [];
  if (reviewing && solved && task.scene.id !== 'D50') {
    records.push({
      title: 'Final test results',
      lines: report.rows.map(({ label, detail }) => label + ' · ' + detail),
    });
  }
  const history = records.map(({ title, lines }) => (
    <details key={title}>
      <summary>{title}</summary>
      <ul className="ex-checks">
        {lines.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    </details>
  ));
  if (reviewing) return solved ? <section aria-label="Your test record">{history}</section> : null;
  const options = task.compared && !solved ? task.choices() : [];
  const level = Math.max(hints, guided ? Math.min(tries, 3) : 0);
  const edit = async (key: string) => {
    if (task.edit(key)) {
      setTries(0);
      setReplay(undefined);
      setRejected({});
      setReport(undefined);
    } else {
      if (!guided) await onRejected();
      setRejected({ ...rejected, [key]: task.notice });
    }
  };
  const trips =
    report?.rows
      .map((r) => ({ label: r.label, trip: r.replay ?? r.trip }))
      .filter((r) => r.trip?.transfers.length) ?? [];
  return (
    <>
      <p>{task.task}</p>
      {task.tray && <h2>Your school</h2>}
      <ul className={task.tray ? 'ex-layout' : 'ex-checks'}>
        {task.status().map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
      {history}
      <div role="status">
        {report && (
          <div className="ex-feedback">
            <strong>Test {tries}</strong>
            <ul className="ex-checks">
              {report.rows.map(({ label, detail }, i) => (
                <li key={i}>
                  {label} · {detail}
                </li>
              ))}
            </ul>
          </div>
        )}
        {!report && task.notice && <p>{task.notice}</p>}
        {report?.interrupted && <p>{task.notice}</p>}
        {!solved && level > 0 && <p>{task.clues[level - 1]}</p>}
        {!solved && !guided && !hints && tries >= 2 && (
          <p>The setup is unchanged. Try a change or ask for a hint.</p>
        )}
      </div>
      {solved ? (
        <button className="ex-main" data-action="continue" onClick={onSolved}>
          Explain what happened
        </button>
      ) : (
        <>
          <button
            className="ex-main"
            data-action="test"
            onClick={() => {
              setReport(task.test());
              setReplay(undefined);
              setTries((t) => t + 1);
            }}
          >
            Test all trips
          </button>
          {options.length > 0 && (
            <>
              <h2>{task.tray ? 'Device tray' : 'What will you change?'}</h2>
              <div className="ex-answers">
                {options.map(({ key, label }) => {
                  const cue = level === 3 && task.cue() === key;
                  return (
                    <div key={key}>
                      <button
                        style={{ width: '100%' }}
                        data-action={key}
                        disabled={!!rejected[key]}
                        className={cue ? 'ex-focus-node' : ''}
                        onClick={() => edit(key)}
                      >
                        {cue ? 'Try this · ' : ''}
                        {label}
                        {rejected[key] ? ' · Already tried' : ''}
                      </button>
                      {rejected[key] && <p role="status">{rejected[key]}</p>}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}
      {trips.map(
        ({ label, trip }, i) =>
          trip && (
            <details
              key={tries + '-' + i}
              open={replay === i}
              onToggle={(e) => {
                if (e.currentTarget.open) setReplay(i);
                else setReplay((old) => (old === i ? undefined : old));
              }}
            >
              <summary>Replay · {label}</summary>
              {replay === i && <TripPlayer trip={trip} names={task.scene.names} reducedMotion={reduced} />}
            </details>
          ),
      )}
    </>
  );
}
