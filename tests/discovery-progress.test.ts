import { it, expect } from 'vitest';
import { begin } from '../src/discovery/lesson';
import { recordAttempt, nextCase, validSkill } from '../src/discovery/progress';
import { readSkills } from '../src/storage/discovery';

it('counts guided completion separately from a new independent repair and a delayed review', () => {
  const week = 7 * 24 * 3600 * 1000;
  const guided = { ...begin('D01', 'guided'), stage: 'complete' as const, firstCorrect: false, hints: 3 };
  const initial = recordAttempt(undefined, guided, 10);
  expect(initial.understood).toBe(10);
  expect(initial.applied).toBeUndefined();
  const independent = { ...begin('D01', 'a'), stage: 'complete' as const, firstCorrect: true };
  expect(recordAttempt(undefined, independent, 14).applied).toBeUndefined();
  const helped = recordAttempt(initial, { ...independent, hints: 1 }, 20);
  expect(nextCase(helped, 20)).toBe('b');
  expect(recordAttempt(helped, independent, 25).applied).toBeUndefined();
  const other = { ...independent, variant: 'b' as const };
  const wrong = recordAttempt(helped, { ...other, firstCorrect: false }, 30);
  expect(wrong.applied).toBeUndefined();
  expect(wrong.variation).toBeGreaterThan(0);
  const passed = recordAttempt(helped, other, 40);
  expect(passed.applied).toBe(40);
  const review = { ...other, variant: 'review' as const };
  for (const early of [5, week + 39]) expect(recordAttempt(passed, review, early).retained).toBeUndefined();
  expect(nextCase(passed, week + 40)).toBe('review');
  const done = recordAttempt(passed, review, week + 40);
  expect(done.retained).toBe(week + 40);
  expect(recordAttempt(done, { ...independent, hints: 1 }, week + 45).retained).toBe(done.retained);
  const assistedReview = recordAttempt(passed, { ...review, hints: 3 }, week + 40);
  expect(recordAttempt(assistedReview, review, week + 45).retained).toBeUndefined();
  expect(validSkill(done)).toBe(true);
  expect(validSkill({ ...done, version: 2 })).toBe(false);
  expect(validSkill({ ...done, applied: 'yesterday' })).toBe(false);
  expect(validSkill(null)).toBe(false);
});

it('reports unavailable storage instead of pretending a record was saved', async () => {
  await expect(readSkills()).rejects.toThrow();
});
