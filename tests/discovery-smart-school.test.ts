import { expect, it } from 'vitest';
import { smartSchool } from '../src/discovery/smartSchoolWorld';
import { routedClubs } from '../src/discovery/routedClubs';
import { missionFor } from '../src/discovery/missions';
import { smartIds } from '../src/discovery/scenes';
import { cable } from '../src/discovery/scenes';
import { checkCases } from './investigation-cases';
import { SwitchDevice } from '../src/engine';

it('D26 requires both club pairs and refuses an unplugged desk as proof of separation', () => {
  const task = smartSchool('D26', 'guided', 0);
  expect(task.test().rows.map((r) => r.ok)).toEqual([true, true, true]);
  expect(task.edit('art-12')).toBe(true);
  expect(task.accept(task.test())).toBe(false);
  expect(task.edit('music-34')).toBe(true);
  const report = task.test();
  expect(report.rows.map((r) => r.ok)).toEqual([true, true, false]);
  expect(task.accept(report)).toBe(true);
  task.scene.network.disconnect(cable(task.scene, 'H3', 'S1')!.id);
  expect(task.accept(task.test())).toBe(false);
});

it('D27 and D28 reject a wrong access group or a trunk carrying only one club', () => {
  for (const id of ['D27', 'D28'] as const) {
    const task = smartSchool(id, 'guided', 0);
    task.test();
    task.edit(task.cue());
    expect(task.accept(task.test())).toBe(true);
    const sw = task.scene.network.devices.get('S1') as SwitchDevice;
    if (id === 'D27') sw.setAccessVlan('p1', 20);
    else sw.setTrunkAllowedVlans('p4', [20]);
    expect(task.accept(task.test())).toBe(false);
  }
});

checkCases(['D26', 'D27', 'D28'] as const, smartSchool);
checkCases(['D29', 'D30'] as const, routedClubs);
it('routes the clubs to access, tagging and routing labs', () => {
  expect(smartIds.map((id) => missionFor(id).lab)).toEqual(['L06', 'L06', 'L07', 'L07', 'L24']);
});
