import { expect, it } from 'vitest';
import { builder } from '../src/discovery/builder';
import { ip, pc } from '../src/discovery/investigation';

it.each([
  ['layout-a', '192.168.50.10', '192.168.50.74'],
  ['layout-b', '192.168.50.138', '192.168.50.202'],
])('D46 validates a built model for %s', (layout, deskAddress, libraryAddress) => {
  const task = builder('D46', 'guided', 0);
  expect(task.compared).toBe(true);
  expect(task.edit('layout-overlap')).toBe(false);
  expect(task.edit(layout)).toBe(true);
  expect(task.edit('gateways-shared')).toBe(false);
  expect(task.edit('gateways-local')).toBe(true);
  expect(task.edit('policy-all')).toBe(false);
  expect(task.edit('policy-library')).toBe(true);
  expect(task.history?.()[0].lines).toHaveLength(3);
  const unbuilt = task.test();
  expect(task.accept(unbuilt)).toBe(false);
  expect(pc(task.scene, 'LIB').getInterface('eth0')!.ip).toBeNull();
  expect(task.edit('build-model')).toBe(true);
  expect(task.accept(unbuilt)).toBe(false);
  const working = task.test();
  expect(task.accept(working), JSON.stringify(working.rows.map((row) => row.detail))).toBe(true);
  expect(pc(task.scene, 'H1').getInterface('eth0')!.ip!.addr).toBe(ip(deskAddress));
  expect(pc(task.scene, 'LIB').getInterface('eth0')!.ip!.addr).toBe(ip(libraryAddress));
  expect(working.rows[2].replay?.to).toBe('LIB');
  expect(working.rows[3].detail).toBe('Stopped by the planned visitor rule');
  pc(task.scene, 'R1').fw.filter.forward.rules.length = 0;
  const openClass = task.test();
  expect(openClass.rows[3].ok).toBe(false);
  expect(task.accept(openClass)).toBe(false);
  expect(task.accept(working)).toBe(false);
});

it('D46 rejects a working link when the actual addressing or gateway differs from the plan', () => {
  const task = builder('D46', 'a', 0);
  for (const key of ['layout-b', 'gateways-local', 'policy-library', 'build-model']) {
    expect(task.edit(key)).toBe(true);
  }
  const first = task.test();
  expect(task.accept(first)).toBe(true);
  pc(task.scene, 'H1').setIp('eth0', ip('192.168.51.139'), 26);
  expect(task.accept(task.test())).toBe(false);
  expect(task.accept(first)).toBe(false);
  pc(task.scene, 'H1').setIp('eth0', ip('192.168.51.138'), 26);
  pc(task.scene, 'GUEST').delRoute(0, 0);
  expect(task.accept(task.test())).toBe(false);
});

it.each([
  ['guided', 'gateway-PC1'],
  ['a', 'wire-PC2'],
  ['b', 'address-PC3'],
  ['review', 'gateway-PC4'],
] as const)('D49 %s records a real failure and two controls before the fresh repair test', (variant, repair) => {
  const task = builder('D49', variant, 0);
  expect(task.edit(repair)).toBe(false);
  const before = task.test();
  expect(before.rows.map(row => row.ok)).toEqual([false, true, true]);
  expect(before.rows[0].replay?.to).toBe('SRV1');
  expect(before.rows[1].replay?.to).toBe('SRV1');
  expect(before.rows[2].trip?.from).not.toBe(before.rows[2].trip?.to);
  expect(task.accept(before)).toBe(false);
  const wrong = task.choices().find(choice => choice.key !== repair)!;
  expect(task.edit(wrong.key)).toBe(false);
  expect(task.cue()).toBe(repair);
  expect(task.edit(repair)).toBe(true);
  expect(task.accept(before)).toBe(false);
  expect(task.history?.().map(entry => entry.lines.length)).toEqual([3, 1]);
  const after = task.test();
  expect(after.rows.map(row => row.ok)).toEqual([true, true, true]);
  expect(task.accept(after)).toBe(true);
  expect(before.rows.map(row => row.label)).toEqual(after.rows.map(row => row.label));
  expect(task.accept({ ...after, rows: before.rows })).toBe(false);
  pc(task.scene, before.rows[2].trip!.to).getInterface('eth0')!.up = false;
  expect(task.accept(task.test())).toBe(false);
});
