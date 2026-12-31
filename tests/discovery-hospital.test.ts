import { expect, it } from 'vitest';
import { hospital } from '../src/discovery/hospitalWorld';
import { cable, hospitalIds } from '../src/discovery/scenes';
import { advance, begin } from '../src/discovery/lesson';
import { missionFor } from '../src/discovery/missions';
import { pc } from '../src/discovery/investigation';
import { checkCases } from './investigation-cases';

checkCases(hospitalIds, hospital);

it('keeps the original control for either order of the two repairs', () => {
  for (const first of ['plug-PC3', 'save-192.168.2.50']) {
    const task = hospital('D25', 'guided', 0);
    const start = task.test();
    expect(start.rows.map((r) => r.ok)).toEqual([true, false, true, false]);
    expect(task.edit(first)).toBe(true);
    const middle = task.test();
    expect(task.accept(middle)).toBe(false);
    expect(task.edit(task.cue())).toBe(true);
    expect(task.accept(middle)).toBe(false);
    expect(task.accept(task.test())).toBe(true);
    task.scene.network.disconnect(cable(task.scene, 'PC2', 'S1')!.id);
    expect(task.accept(task.test())).toBe(false);
  }
});

it('does not accept a typed tablet number in place of a confirmed loan', () => {
  const task = hospital('D23', 'guided', 0);
  task.test();
  task.edit('request');
  const client = pc(task.scene, 'H1');
  expect(client.dhcpBinding).toBeTruthy();
  client.dhcpBinding = null;
  const report = task.test();
  expect(report.rows.map((r) => r.ok)).toEqual([true, true, false]);
  expect(task.accept(report)).toBe(false);
});

it('connects each repair to its matching course lab', () => {
  expect(hospitalIds.map((id) => missionFor(id).lab)).toEqual(['L05', 'L02', 'L12', 'L11', 'L23']);
});

it('rejects a duplicate, a paused service and a page with the wrong contents', () => {
  const number = hospital('D22', 'guided', 0);
  number.test();
  expect(number.edit('set-192.168.10.10')).toBe(false);
  expect(number.accept(number.test())).toBe(false);
  const tablet = hospital('D23', 'a', 0);
  tablet.test();
  tablet.edit('request');
  expect(tablet.accept(tablet.test())).toBe(false);
  for (const id of ['D24', 'D25'] as const) {
    const task = hospital(id, 'guided', 0);
    task.test();
    if (id === 'D25') task.edit('plug-PC3');
    expect(task.accept(task.test())).toBe(false);
    task.edit(task.cue());
    pc(task.scene, 'SRV1').httpServer!.body = 'Other site';
    expect(task.accept(task.test())).toBe(false);
  }
});

it('mirrors the loose plug and sender on the first independent case', () => {
  const task = hospital('D21', 'a', 0);
  expect(task.test().rows.map((r) => [r.label, r.ok])).toEqual([
    ['Ben → Mia', true],
    ['Ben → Jo', false],
  ]);
  expect(task.edit('plug-H2')).toBe(true);
  expect(task.accept(task.test())).toBe(true);
});

it('D21 compares Mia to Jo and Ben before repair and needs two fresh replies and an explanation', () => {
  const task = hospital('D21', 'guided', 0);
  expect(task.edit('plug-H3')).toBe(false);
  const before = task.test();
  expect(before.rows.map((r) => [r.label, r.ok])).toEqual([
    ['Mia → Jo', true],
    ['Mia → Ben', false],
  ]);
  expect(task.edit('plug-H2')).toBe(false);
  expect(task.edit('plug-H3')).toBe(true);
  expect(task.accept(before)).toBe(false);
  const after = task.test();
  expect(task.accept(after)).toBe(true);
  const s = advance(advance(begin('D21', 'guided'), { type: 'predict', choice: 'unsure' }), {
    type: 'solved',
  });
  expect(s.stage).toBe('explain');
  expect(advance(s, { type: 'explain', choice: 'control' }).stage).toBe('complete');
  task.scene.network.disconnect(cable(task.scene, 'H2', 'S1')!.id);
  expect(task.accept(task.test())).toBe(false);
});
