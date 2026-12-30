import { useEffect, useState } from 'react';
import { LessonNotes, QuickCheck } from './LessonNotes';
import { getLessonForLab, type LabDefinition, type LabGradeReport } from '../labs';

interface LabOverlayProps {
  lab: LabDefinition;
  report: LabGradeReport | null;
  stale?: boolean;
  onCheck: () => void;
  onReset: () => void;
}

function isProbe(lab: LabDefinition, index: number) {
  return ['ping', 'ping6', 'httpGetCheck', 'tracerouteHops'].includes(lab.checks[index].check);
}

export function LabOverlay({ lab, report, stale = false, onCheck, onReset }: LabOverlayProps) {
  const [hintsShown, setHintsShown] = useState(0);
  const [notesOpen, setNotesOpen] = useState(false);
  const [expandedChecks, setExpandedChecks] = useState<Record<number, boolean>>({});
  const lesson = lab.isCustom ? null : getLessonForLab(lab.id);
  const passed = Boolean(report?.allPassed && !stale);
  const guidedRepair = !lab.isCustom && lab.mode === 'troubleshooting' && lab.hints.length > 0;
  const solutionIndex = guidedRepair ? lab.hints.length - 1 : -1;
  // Exact grader targets (e.g. a missing route) give away the repair.
  const protectSolution = guidedRepair && !passed && hintsShown <= solutionIndex;

  useEffect(() => {
    setHintsShown(0);
    setNotesOpen(false);
    setExpandedChecks({});
  }, [lab.id, lab.isCustom]);

  return (
    <>
      <div className="card lab-brief">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <strong>
            {lab.id}: {lab.title}
          </strong>
          <span className="pill">{lab.mode}</span>
        </div>
        {lesson?.observe && <p style={{ margin: '4px 0' }}><strong>Start here</strong><br />{lesson.observe}</p>}
        <strong>{lab.mode === 'troubleshooting' ? 'Investigate and test' : 'Configure and test'}</strong>
        <ol style={{ margin: '4px 0', paddingLeft: 18 }}>
          {lab.objectives.map((obj, idx) => (
            <li key={idx} style={{ marginBottom: 4 }}>
              {lab.isCustom ? obj : obj.replaceAll('`', '')}
            </li>
          ))}
        </ol>
        <div className="row">
          <button className={passed ? undefined : 'primary'} onClick={onCheck}>{passed ? 'Check again' : 'Check lab'}</button>
          {!passed && hintsShown < lab.hints.length && (
            <button onClick={() => setHintsShown((h) => h + 1)}>
              {hintsShown === solutionIndex ? 'Show solution' : hintsShown ? 'Next hint' : 'Show a hint'}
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

      {!passed && hintsShown > 0 && (
        <div className="card lab-brief" aria-live="polite">
          {lab.hints.slice(0, hintsShown).map((hint, i) => (
            <div key={i}>
              <strong>{i === solutionIndex ? 'Solution' : 'Hint ' + (i + 1)}</strong>
              <div>{lab.isCustom ? hint : hint.replaceAll('`', '')}</div>
            </div>
          ))}
        </div>
      )}

      {passed && (
        <div className="card lab-brief">
          <strong>Why it works</strong>
          <div>{lab.explanation}</div>
          {lesson && <QuickCheck checkpoint={lesson.checkpoint} practice={lesson.practice} />}
        </div>
      )}

      {notesOpen && lesson && (
        <div className="card">
          <strong>Lesson {lesson.code} · {lesson.title}</strong>
          <LessonNotes lesson={lesson} />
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
          {protectSolution && report.results.some((r) => !isProbe(lab, r.index)) && (
            <div className="muted">
              The score includes setup checks. Their exact settings stay hidden until you solve the lab or reveal the solution.
            </div>
          )}
          {report.results.map((r) => {
            if (protectSolution && !isProbe(lab, r.index)) return null;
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
        </div>
      )}
    </>
  );
}
