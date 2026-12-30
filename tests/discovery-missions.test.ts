import { it, expect } from 'vitest';
import { buildScene, cable, editScene, evaluateGoal, type Pair } from '../src/discovery/scenes';
import { probe } from '../src/discovery/probe';
import { missionFor } from '../src/discovery/missions';

for (const id of ['D02', 'D03', 'D04', 'D05'] as const) {
  it.each(['guided', 'a', 'b', 'review'] as const)(
    id + ' checks fresh targets and controls in %s',
    (variant) => {
      const s = buildScene(id, variant);
      expect(missionFor(id).answers).toHaveLength(3);
      const run = () => s.goals.map(([a, b]) => probe(s, a, b));
      const wire = ([a, b]: Pair) => editScene(s, { a, b, type: cable(s, a, b) ? 'disconnect' : 'connect' });
      if (id === 'D02') {
        const other = s.goals[0][1] === 'H2' ? 'H3' : 'H2';
        const wrong = probe(s, 'H1', other);
        expect(wrong.result.ok).toBe(true);
        expect(evaluateGoal(s, [wrong]).passed).toBe(false);
        expect(evaluateGoal(s, run()).passed).toBe(true);
        return;
      }
      if (s.breakPair) {
        expect(evaluateGoal(s, run()).passed).toBe(true);
        expect(wire(s.breakPair)).toBe(true);
      }
      const before = run();
      expect(evaluateGoal(s, before).passed).toBe(false);
      if (id !== 'D04') {
        expect(before[0].result.ok).toBe(false);
        expect(before[1].result.ok).toBe(true);
      }
      for (const pair of s.allowed.slice().reverse()) if (!cable(s, ...pair)) expect(wire(pair)).toBe(true);
      const after = run();
      expect(evaluateGoal(s, after.slice(0, 1)).passed).toBe(false);
      expect(evaluateGoal(s, after).passed).toBe(true);
      expect(wire(s.allowed[0])).toBe(true);
      expect(evaluateGoal(s, after).passed).toBe(false);
    },
  );
}
