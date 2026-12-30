import { it, expect } from 'vitest';
import { buildPilotForm, formPassed } from '../src/discovery/pilotForms';
import { probe } from '../src/discovery/probe';
import { editScene } from '../src/discovery/scenes';
it.each(['A', 'B', 'C'] as const)('reserves two pairs for form %s', (form) => {
  const scene = buildPilotForm(form);
  const test = () => scene.goals.map(([a, b]) => probe(scene, b, a));
  const before = test();
  expect(before.map((t) => t.result.ok)).toEqual([false, true]);
  const loose = form === 'B' ? 'H1' : 'H2';
  expect(editScene(scene, { type: 'connect', a: loose, b: 'S1' })).toBe(true);
  const results = test();
  expect(formPassed(scene, results.slice(0, 1))).toBe(false);
  expect(formPassed(scene, [...before, results[0]])).toBe(false);
  expect(formPassed(scene, results)).toBe(true);
});
