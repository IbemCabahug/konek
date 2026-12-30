import { useState } from 'react';
import type { CourseLesson, LessonCheckpoint } from '../labs';

export function LessonNotes({ lesson }: { lesson: CourseLesson }) {
  const investigate = lesson.mode === 'troubleshooting';
  return (
    <div className="lesson-notes">
      <div className="lesson-analogy">{lesson.analogy}</div>
      <strong>{investigate ? 'How to investigate' : 'Try it step by step'}</strong>
      <ol>
        {lesson.tryItSteps.map((step) => <li key={step}>{step}</li>)}
      </ol>
      <details>
        <summary>How it works</summary>
        <ul>
          {lesson.keyPoints.map((point) => <li key={point}>{point}</li>)}
        </ul>
      </details>
      <details>
        <summary>Terminal commands</summary>
        <div className="muted">Enter one command at a time on the device named in the steps.</div>
        <div className="cmd-table">
          {lesson.commands.map(({ cmd, note }) => (
            <div key={cmd} className="cmd-row">
              <code className="mono">{cmd}</code>
              <span>{note}</span>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}

export function QuickCheck({ checkpoint, practice }: { checkpoint: LessonCheckpoint; practice?: string }) {
  const [choice, setChoice] = useState<number | null>(null);
  const correct = choice === checkpoint.correct;
  return (
    <div className="quick-check" role="group" aria-label="Check your understanding">
      <strong>Check your understanding</strong>
      <span>{checkpoint.question}</span>
      {checkpoint.options.map((option, index) => (
        <button
          type="button"
          key={option}
          aria-pressed={choice === index}
          className={choice === index ? (correct ? 'ok' : 'active') : ''}
          onClick={() => setChoice(index)}
        >
          {option}
        </button>
      ))}
      <div role="status" className={choice === null ? 'muted' : 'status-banner ' + (correct ? 'ok' : 'warn')}>
        {choice === null
          ? 'Practice only. Your lab result stays the same.'
          : correct ? 'Correct. ' + checkpoint.explanation : 'Try again. ' + checkpoint.explanation}
      </div>
      {practice && <div className="lesson-analogy"><strong>Try it on your own</strong>{practice}</div>}
    </div>
  );
}
