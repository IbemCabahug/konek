import { parseSkills, exportSkills } from '../src/storage/discovery';
import { expect, it } from 'vitest';
import { advance, begin } from '../src/discovery/lesson';
import { missionIds, buildScene } from '../src/discovery/scenes';
import { missionFor } from '../src/discovery/missions';
import { ALL_LABS } from '../src/labs/catalog';
import { nextCase, recordAttempt, validSkill } from '../src/discovery/progress';
import { probe } from '../src/discovery/probe';

it('routes each first-world task to a relevant working lab', () => {
  expect(missionIds.slice(0, 5).map((id) => missionFor(id).lab)).toEqual(['B01', 'L02', 'L05', 'L01', 'L03']);
});
it('includes ten full worlds with working bridges and unique choices', () => {
  expect(missionIds).toHaveLength(50);
  expect(ALL_LABS).toHaveLength(28);
  for (const [index, id] of missionIds.entries()) {
    expect(id).toBe('D' + String(index + 1).padStart(2, '0'));
    const m = missionFor(id);
    expect(ALL_LABS.some((l) => l.id === m.lab)).toBe(true);
    expect(new Set(m.answers.map((x) => x.id)).size).toBe(3);
    expect(m.answers.filter((x) => x.id === m.correct)).toHaveLength(1);
  }
});
it('round trips a full map with the original format and assistance history', () => {
  const records = missionIds.map((missionId) => ({
    missionId,
    version: 1 as const,
    discovered: 1,
    understood: 2,
    applied: 3,
    retained: 700000000,
    reviewDay: 7 as const,
    last: 'review' as const,
    variation: 123,
    blocked: ['a' as const],
  }));
  expect(parseSkills(exportSkills(records))).toEqual(records);
});
it('remembers every incorrect explanation and ignores repeat taps until a fresh try', () => {
  const s = { ...begin('D01', 'a'), stage: 'explain' as const };
  const wrong = advance(advance(s, { type: 'explain', choice: 'website' }), {
    type: 'explain',
    choice: 'same',
  });
  expect(wrong.rejected).toEqual(['website', 'same']);
  expect(advance(wrong, { type: 'explain', choice: 'website' })).toBe(wrong);
  expect(advance(wrong, { type: 'retry' }).rejected).toEqual([]);
  expect(advance(wrong, { type: 'explain', choice: 'reply' }).firstCorrect).toBe(false);
});
it('counts tests on the same disconnected setup and clears guidance after a change', () => {
  const scene = buildScene('D01', 'guided');
  let s = advance(begin('D01', 'guided'), { type: 'predict', choice: 'yes' });
  for (let seq = 1; seq <= 3; seq++) {
    s = advance(s, { type: 'observe', trip: probe(scene, 'PC1', 'PC2'), seq, attempt: 0 });
    expect(s.misses).toBe(seq);
  }
  expect(advance(s, { type: 'edit', revision: 1 }).misses).toBe(0);
});
it('offers reviews at 1, 3, 7 and 30 days without awarding retention early', () => {
  const day = 86400000;
  let r = recordAttempt(undefined, { ...begin('D01', 'guided'), stage: 'complete' }, 0);
  r = recordAttempt(r, { ...begin('D01', 'a'), stage: 'complete', firstCorrect: true }, 1);
  for (const days of [1, 3, 7, 30]) {
    expect(nextCase(r, days * day)).not.toBe('review');
    expect(nextCase(r, days * day + 1)).toBe('review');
    r = recordAttempt(
      r,
      { ...begin('D01', 'review', r.variation), stage: 'complete', firstCorrect: true },
      days * day + 1,
    );
    expect(validSkill(r)).toBe(true);
    expect(r.retained).toBe(days >= 7 ? 7 * day + 1 : undefined);
  }
  expect(nextCase(r, 50 * day)).not.toBe('review');
});
it('accepts only portable Explorer records without unexpected fields or duplicates', () => {
  const old = {
    missionId: 'D01',
    variation: 0,
    version: 1,
    blocked: [],
    last: 'guided',
    discovered: 8,
    understood: 9,
  } as const;
  const file = JSON.stringify({ format: 'konek-explorer-v1', skills: [old] });
  expect(parseSkills(file)).toEqual([old]);
  expect(parseSkills(exportSkills(parseSkills(file)))).toEqual([old]);
  for (const bad of [
    [old, old],
    [{ ...old, version: 2 }],
    [{ ...old, privateNote: 'secret' }],
    [{ ...old, missionId: 'B01' }],
  ]) {
    expect(() => parseSkills(JSON.stringify({ format: 'konek-explorer-v1', skills: bad }))).toThrow();
  }
  expect(() => parseSkills('{}')).toThrow();
});
it('blocks independent address credit after selecting the wrong recipient', () => {
  const scene = buildScene('D02', 'a');
  const s = advance(begin('D02', 'a'), {
    type: 'observe',
    attempt: 0,
    seq: 1,
    trip: probe(scene, 'H1', 'H2'),
    metGoal: false,
  });
  expect(s.firstCorrect).toBe(false);
  expect(advance(s, { type: 'retry' }).firstCorrect).toBe(false);
});
