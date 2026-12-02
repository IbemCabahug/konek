import { useState } from 'react';
import { getLessonForLab, type LabDefinition, type LabGradeReport } from '../labs';

interface LabOverlayProps {
  lab: LabDefinition;
  report: LabGradeReport | null;
  stale?: boolean;
  onCheck: () => void;
  onReset: () => void;
}

export function LabOverlay({ lab, report, stale = false, onCheck, onReset }: LabOverlayProps) {
  const [hintsShown, setHintsShown] = useState(0);
  const [notesOpen, setNotesOpen] = useState(false);
  const lesson = getLessonForLab(lab.id);

  return (
    <>
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <strong>
            {lab.id}: {lab.title}
          </strong>
          <span className="pill">{lab.mode}</span>
        </div>
        <ol style={{ margin: '4px 0', paddingLeft: 18 }}>
          {lab.objectives.map((obj, idx) => (
            <li key={idx} style={{ marginBottom: 4 }}>
              {obj}
            </li>
          ))}
        </ol>
        <div className="row">
          <button className="primary" onClick={onCheck}>
            Check lab
          </button>
          {hintsShown < lab.hints.length && (
            <button onClick={() => setHintsShown((h) => h + 1)}>
              Hint ({hintsShown}/{lab.hints.length})
            </button>
          )}
          {lesson && (
            <button
              className={notesOpen ? 'active' : ''}
              onClick={() => setNotesOpen((v) => !v)}
            >
              {notesOpen ? 'Hide notes' : 'Lesson notes'}
            </button>
          )}
          <button
            className="danger"
            onClick={() => {
              if (window.confirm(`Reset ${lab.id} back to its initial state?`)) {
                setHintsShown(0);
                onReset();
              }
            }}
          >
            Reset lab
          </button>
        </div>
      </div>

      {notesOpen && lesson && (
        <div className="card">
          <strong>
            Lesson {lesson.code}: {lesson.title}
          </strong>
          <ul style={{ margin: '2px 0', paddingLeft: 18 }}>
            {lesson.keyPoints.map((pt, i) => (
              <li key={i} className="muted" style={{ marginBottom: 4 }}>
                {pt}
              </li>
            ))}
          </ul>
          {lesson.commands.length > 0 && (
            <div className="cmd-table">
              {lesson.commands.map((c, i) => (
                <div key={i} className="cmd-row">
                  <code className="mono">{c.cmd}</code>
                  <span className="muted">{c.note}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {hintsShown > 0 && (
        <div className="card">
          <strong>Hints</strong>
          {lab.hints.slice(0, hintsShown).map((hint, i) => (
            <div key={i} className="muted">
              {i + 1}. {hint}
            </div>
          ))}
        </div>
      )}

      {report && (
        <div className="card">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <strong>
              Checks ({report.passedCount}/{report.totalCount})
            </strong>
            <span className={`pill ${stale ? 'warn' : report.allPassed ? 'ok' : 'fail'}`}>
              {stale
                ? `Last check · ${report.allPassed ? 'Passed' : 'Incomplete'}`
                : report.allPassed
                  ? 'Passed'
                  : 'Incomplete'}
            </span>
          </div>
          {stale && (
            <div className="status-banner warn" role="status">
              Network changed. Check lab again.
            </div>
          )}
          {report.results.map((r) => (
            <div key={r.index} className="lab-check-row">
              <div className="lab-check-info">
                <div style={{ fontWeight: 600, fontSize: 13 }}>{r.label}</div>
                <div className="muted">{r.detail}</div>
              </div>
              <span className={`pill status-badge ${r.pass ? 'ok' : 'fail'}`}>
                {r.pass ? 'PASS' : 'FAIL'}
              </span>
            </div>
          ))}
          {report.allPassed && (
            <div className="status-banner" style={{ borderRadius: 6 }}>
              <strong>Why it works:</strong> {lab.explanation}
            </div>
          )}
        </div>
      )}
    </>
  );
}
