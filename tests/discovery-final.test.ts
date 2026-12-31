import { expect, it } from 'vitest';
import { finalBuild } from '../src/discovery/finalBuild';
import { pc } from '../src/discovery/investigation';
import { buildSchools } from '../src/discovery/buildSchools';
import { builder } from '../src/discovery/builder';
import { checkCases } from './investigation-cases';
import { builderIds } from '../src/discovery/scenes';
import { missionFor } from '../src/discovery/missions';

checkCases(['D46', 'D49'] as const, builder);
checkCases(['D47', 'D48'] as const, buildSchools);
checkCases(['D50'] as const, finalBuild);
it('D50 records each phase only after the entire test finishes', () => {
  const task = finalBuild('D50', 'guided', 0);
  for (const key of ['gate', 'room-A', 'room-B', 'desk-A', 'desk-B', 'guest', 'public-A', 'private-B', 'rule'])
    expect(task.edit(key)).toBe(true);
  const scheduler = task.scene.network.scheduler;
  for (const [index, next] of ['fault', 'fix-PUB', ''].entries()) {
    // The first ping uses 5 seconds. Interrupt the following page check.
    scheduler.schedule(5100, () => scheduler.onLimitReached?.('test interruption'));
    const partial = task.test();
    expect(partial.interrupted).toBe(true);
    expect(task.accept(partial)).toBe(false);
    expect(task.history!()).toHaveLength(index);
    if (next) expect(task.edit(next)).toBe(false);
    expect(task.accept(task.test())).toBe(!next);
    expect(task.history!()).toHaveLength(index + 1);
    if (next) expect(task.edit(next)).toBe(true);
  }
});

it('D48 waits for a complete comparison before offering the return route', () => {
  const task = buildSchools('D48', 'guided', 0);
  task.test();
  expect(task.edit('connect-branch')).toBe(true);
  const scheduler = task.scene.network.scheduler;
  scheduler.schedule(15100, () => scheduler.onLimitReached?.('test interruption'));
  expect(task.test().interrupted).toBe(true);
  expect(task.edit('restore-route')).toBe(false);
  task.test();
  expect(task.edit('restore-route')).toBe(true);
});
it.each([
  ['A', 'B'],
  ['B', 'A'],
  ['A', 'A'],
  ['B', 'B'],
])('accepts public in %s, private in %s and proves three stages', (pub, priv) => {
  const t = finalBuild('D50', 'guided', 0);
  expect(t.scene.network.devices.size).toBe(0);
  expect(t.edit('fault')).toBe(false);
  for (const key of [
    'room-B',
    'room-A',
    'desk-B',
    'gate',
    'desk-A',
    'guest',
    'private-' + priv,
    'public-' + pub,
    'rule',
  ]) {
    expect(t.edit(key), key).toBe(true);
  }
  const before = t.test();
  expect(t.accept(before)).toBe(false);
  expect(t.edit('fault')).toBe(true);
  expect(t.edit('fix-PUB')).toBe(false);
  const broken = t.test();
  expect(t.accept(broken)).toBe(false);
  expect(t.edit('fix-G')).toBe(false);
  expect(t.edit('fix-PUB')).toBe(true);
  expect(t.accept(before)).toBe(false);
  expect(t.accept(t.test())).toBe(true);
  expect(t.history!()).toHaveLength(3);
  pc(t.scene, 'FW1').fw.filter.forward.rules = [];
  expect(t.accept(t.test())).toBe(false);
});
it('does not allow a missing room, a shared subnet or a lost gateway to qualify for the fault stage', () => {
  const t = finalBuild('D50', 'guided', 0);
  for (const key of ['gate', 'room-A', 'desk-A', 'guest', 'public-A', 'private-A', 'rule']) t.edit(key);
  t.test();
  expect(t.edit('fault')).toBe(false);
  t.edit('room-B');
  t.edit('desk-B');
  pc(t.scene, 'FW1').getInterface('g0/1')!.ip = pc(t.scene, 'FW1').getInterface('g0/0')!.ip;
  t.test();
  expect(t.edit('fault')).toBe(false);
});
it('maps the final five projects to real labs', () => {
  expect(builderIds.map((id) => missionFor(id).lab)).toEqual(['B03', 'L21', 'L22', 'L23', 'L22']);
});
