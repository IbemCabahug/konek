import { expect, it } from 'vitest';
import { advance, begin } from '../src/discovery/lesson';
import { buildScene, editScene } from '../src/discovery/scenes';
import { probe } from '../src/discovery/probe';
import { explainTrip } from '../src/discovery/feedback';

it.each(['yes', 'no', 'unsure'] as const)(
  'lets a %s prediction lead to a comparison, explanation and practice',
  (choice) => {
    const scene = buildScene('D01', 'guided');
    let s = advance(begin('D01', 'guided'), { type: 'predict', choice });
    expect(s.stage).toBe('experiment');
    const observe = (seq: number) => ({
      type: 'observe' as const,
      trip: probe(scene, 'PC1', 'PC2'),
      attempt: 0,
      seq,
    });
    const miss = observe(1);
    expect(explainTrip(scene, miss.trip).observation).toContain('No reply');
    s = advance(s, miss);
    expect(s.stage).toBe('observe');
    expect(advance(s, miss)).toBe(s);
    editScene(scene, { type: 'connect', a: 'PC1', b: 'PC2' });
    s = advance(s, { type: 'edit', revision: 1 });
    expect(advance(s, { ...miss, seq: 2 })).toBe(s);
    const success = observe(3);
    s = advance(s, success);
    expect(s.stage).toBe('explain');
    const changed = advance(s, { type: 'edit', revision: 2 });
    expect(changed.stage).toBe('experiment');
    expect(advance(changed, { ...success, seq: 4 })).toBe(changed);
    const reset = advance(s, { type: 'retry' });
    expect(advance(reset, success)).toBe(reset);
    s = advance(s, { type: 'explain', choice: 'website' });
    expect(s.stage).toBe('explain');
    s = advance(s, { type: 'explain', choice: 'reply' });
    expect(s.firstCorrect).toBe(false);
    expect(s.stage).toBe('complete');
    expect(advance(s, { type: 'apply' }).variant).toBe('a');
  },
);

it('requires the before test and never counts an interrupted test as evidence', () => {
  const s = advance(begin('D01', 'guided'), { type: 'predict', choice: 'no' });
  expect(advance(s, { type: 'edit', revision: 1 })).toBe(s);
  const trip = probe(buildScene('D01', 'guided'), 'PC1', 'PC2');
  expect(advance(s, { type: 'observe', trip: { ...trip, interrupted: true }, attempt: 0, seq: 1 })).toBe(s);
});
