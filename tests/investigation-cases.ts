import { expect, it } from 'vitest';
import { advance, begin } from '../src/discovery/lesson';
import { missionFor } from '../src/discovery/missions';
import { delay, nextCase, recordAttempt } from '../src/discovery/progress';
import type { CaseId, MissionId } from '../src/discovery/scenes';
import type { Investigation } from '../src/discovery/investigation';

export function checkCases<T extends MissionId>(
  ids: readonly T[],
  build: (id: T, variant: CaseId, n: number) => Investigation,
) {
  for (const id of ids) {
    for (const variant of ['guided', 'a', 'b', 'review'] as const) {
      it.each(variant === 'guided' ? [0] : [0, 1, 2, 3])(
        id + ' verifies ' + variant + ' on setup %i',
        (variation) => {
          const task = build(id, variant, variation);
          const other = build(id, variant, variation);
          const first = task.test();
          expect(task.accept(first)).toBe(false);
          expect(task.compared, JSON.stringify(first.rows.map((r) => r.detail))).toBe(true);
          expect(task.accept(task.test())).toBe(false);
          let report = first;
          for (let i = 0; i < 24 && !task.accept(report); i++) {
            const key = task.cue();
            expect(task.edit(key), key).toBe(true);
            expect(task.accept(report)).toBe(false);
            report = task.test();
          }
          expect(task.accept(report), JSON.stringify(report.rows.map((r) => r.detail))).toBe(true);
          expect(other.accept(report)).toBe(false);
          expect(task.accept({ ...report, revision: 0 })).toBe(false);
          expect(task.accept({ ...report, interrupted: true })).toBe(false);
          expect(task.accept({ ...report, rows: [...first.rows] })).toBe(false);
          expect(task.accept(task.test())).toBe(true);
          expect(task.accept(report)).toBe(false);
        },
      );
    }
    it(id + ' keeps assistance and wrong-first history and rotates reviews', () => {
      const m = missionFor(id);
      const guided = recordAttempt(undefined, { ...begin(id, 'guided'), stage: 'complete' }, 0);
      const rejected = advance(begin(id, 'a'), { type: 'rejectedEdit' });
      expect(advance(rejected, { type: 'retry' }).firstCorrect).toBe(false);
      expect(recordAttempt(guided, rejected, 1).blocked).toEqual(['a']);
      let s = advance(begin(id, 'a'), { type: 'hint' });
      s = advance(s, { type: 'solved' });
      const choice = m.answers.find((a) => a.id !== m.correct)!.id;
      s = advance(s, { type: 'explain', choice });
      expect(advance(s, { type: 'explain', choice })).toBe(s);
      s = advance(s, { type: 'retry' });
      expect(s.hints).toBe(1);
      expect(s.firstCorrect).toBe(false);
      const assisted = recordAttempt(guided, { ...s, stage: 'complete' }, 1);
      expect(assisted.applied).toBeUndefined();
      expect(nextCase(assisted, 2)).toBe('b');
      const applied = recordAttempt(
        assisted,
        { ...begin(id, 'b'), firstCorrect: true, stage: 'complete' },
        2,
      );
      const helped = recordAttempt(applied, { ...begin(id, 'review'), hints: 1 }, delay + 2);
      expect(helped.retained).toBeUndefined();
      expect(helped.variation).toBe(1);
      expect(nextCase(helped, delay + 3)).toBe('review');
      const a = build(id, 'review', 0),
        b = build(id, 'review', 1);
      const describe = (task: Investigation) => [
        task.status(),
        task.task,
        task.choices().map((c) => c.label),
        task.cue(),
      ];
      expect(describe(a)).not.toEqual(describe(b));
      const retained = recordAttempt(
        helped,
        { ...begin(id, 'review', 1), firstCorrect: true, stage: 'complete' },
        delay + 3,
      );
      expect(retained.retained).toBe(delay + 3);
    });
  }
}
