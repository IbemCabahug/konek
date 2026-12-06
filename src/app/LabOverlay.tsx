import { useEffect, useState } from 'react';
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
  const [expandedChecks, setExpandedChecks] = useState<Record<number, boolean>>({});
  const lesson = lab.isCustom ? null : getLessonForLab(lab.id);
  const passed = Boolean(report?.allPassed && !stale);

  useEffect(() => {
    setHintsShown(0);
    setNotesOpen(false);
    setExpandedChecks({});
  }, [lab.id, lab.isCustom]);

  return (
    <>
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <strong>
            {lab.id}: {lab.title}
          </strong>
          <span className="pill">{lab.mode}</span>
        </div>
        {lesson && <p style={{ margin: '4px 0' }}>{lesson.summary}</p>}
        {lesson?.observe && <p style={{ margin: '4px 0' }}><strong>Start here</strong><br />{lesson.observe}</p>}
        <strong>{lab.mode === 'troubleshooting' ? 'Investigate and test' : 'Configure and test'}</strong>
        <ol style={{ margin: '4px 0', paddingLeft: 18 }}>
          {lab.objectives.map((obj, idx) => (
            <li key={idx} style={{ marginBottom: 4 }}>
              {obj}
            </li>
          ))}
        </ol>
        <div className="row">
          <button className={passed ? undefined : 'primary'} onClick={onCheck}>{passed ? 'Check again' : 'Check lab'}</button>
          {!passed && hintsShown < lab.hints.length && (
            <button onClick={() => setHintsShown((h) => h + 1)}>
              {hintsShown ? 'Next hint' : 'Show a hint'}
            </button>
          )}
          {lesson && (
            <button
              className={notesOpen ? 'active' : ''}
              aria-expanded={notesOpen}
              onClick={() => setNotesOpen((v) => !v)}
            >
              {notesOpen ? 'Hide notes' : passed ? 'Review lesson' : 'Lesson notes'}
            </button>
          )}
          <button
            className="danger"
            onClick={() => {
              if (window.confirm('Start this lab again? This clears your current configuration and keeps recorded completion.')) {
                setHintsShown(0);
                setNotesOpen(false);
                setExpandedChecks({});
                onReset();
              }
            }}
          >
            {passed ? 'Retry lab' : 'Reset lab'}
          </button>
        </div>
      </div>

      {notesOpen && lesson && (
        <div className="card">
          <strong>
            Lesson {lesson.code} · {lesson.title}
          </strong>
          {lesson.analogy && <p style={{ margin: '4px 0' }}>{lesson.analogy}</p>}
          <ul style={{ margin: '2px 0', paddingLeft: 18 }}>
            {lesson.keyPoints.map((pt, i) => (
              <li key={i} className="muted" style={{ marginBottom: 4 }}>
                {pt}
              </li>
            ))}
          </ul>
          {lesson.tryItSteps?.length ? (
            <details>
              <summary>Guided walkthrough</summary>
              <ol style={{ margin: '4px 0', paddingLeft: 18 }}>
                {lesson.tryItSteps.map((step) => <li key={step}>{step}</li>)}
              </ol>
            </details>
          ) : null}
          {lesson.checkpoint && <p><strong>Explain your result</strong><br />{lesson.checkpoint}</p>}
          {lesson.commands.length > 0 && (
            <details>
              <summary>KONEK command reference</summary>
              <div className="cmd-table">
                {lesson.commands.map((c, i) => (
                  <div key={i} className="cmd-row">
                    <code className="mono">{c.cmd}</code>
                    <span className="muted">{c.note}</span>
                  </div>
                ))}
              </div>
            </details>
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
            <span role="status" className={`pill ${stale ? 'warn' : report.allPassed ? 'ok' : 'fail'}`}>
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
          {report.results.map((r) => {
            const hasEvidence = Boolean(r.evidence && r.evidence.length > 0);
            const isOpen = Boolean(expandedChecks[r.index]);
            const evidenceId = `lab-check-evidence-${r.index}`;
            return (
              <div key={r.index} className="lab-check-row">
                <div className="lab-check-info">
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{r.label}</div>
                  <div className="muted">{r.detail}</div>
                  {hasEvidence && (
                    <div style={{ marginTop: 4 }}>
                      <button
                        type="button"
                        className="check-evidence-toggle"
                        aria-expanded={isOpen}
                        aria-controls={evidenceId}
                        onClick={() =>
                          setExpandedChecks((prev) => ({
                            ...prev,
                            [r.index]: !prev[r.index],
                          }))
                        }
                      >
                        {isOpen ? 'Hide evidence' : 'Evidence'}
                      </button>
                      {isOpen && (
                        <ul id={evidenceId} className="lab-check-evidence">
                          {r.evidence!.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
                <span className={`pill status-badge ${r.pass ? 'ok' : 'fail'}`}>
                  {r.pass ? 'PASS' : 'FAIL'}
                </span>
              </div>
            );
          })}
          {passed && (
            <div className="status-banner" style={{ borderRadius: 6 }}>
              <strong>Why it works</strong><br />{lab.explanation}
            </div>
          )}
        </div>
      )}
    </>
  );
}
