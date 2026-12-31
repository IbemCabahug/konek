import { expect, it } from 'vitest';
import { detours } from '../src/discovery/detours';
import { ip, pc } from '../src/discovery/investigation';
import { cable } from '../src/discovery/scenes';

it('D34 observes the original route and proves the fresh round trip through a different router', () => {
  const task = detours('D34', 'guided', 0);
  expect(task.edit('cut-north-west')).toBe(false);
  const before = task.test();
  expect(task.compared).toBe(true);
  expect(before.rows.map((row) => row.ok)).toEqual([true, true]);
  expect(before.rows[0].detail).toContain('next stop West router');
  expect(task.accept(before)).toBe(false);
  const closed = cable(task.scene, 'R1', 'R3')!.id;
  expect(task.edit('cut-north-west')).toBe(true);
  expect(task.accept(before)).toBe(false);
  const after = task.test();
  expect(task.accept(after)).toBe(true);
  expect(after.rows[0].detail).toBe('Reply · next stop East router · before West router');
  const interRouter = after.rows[0].trip!.transfers.filter(
    (hop) => hop.kind === 'icmp' && hop.fromDeviceId.startsWith('R') && hop.toDeviceId.startsWith('R'),
  );
  expect(interRouter.map((hop) => hop.fromDeviceId + '→' + hop.toDeviceId)).toEqual([
    'R1→R2',
    'R2→R3',
    'R3→R2',
    'R2→R1',
  ]);
  expect(interRouter.every((hop) => hop.linkId !== closed)).toBe(true);
  expect(task.test().rows[0].ok).toBe(true);
});

it('D34 cannot use a static route to substitute for a learned OSPF detour', () => {
  const task = detours('D34', 'guided', 0);
  task.test();
  task.edit('cut-north-west');
  expect(task.accept(task.test())).toBe(true);
  expect(pc(task.scene, 'R1').addRoute(ip('192.168.20.0'), 24, ip('10.0.12.2'))).toBeNull();
  const bypass = task.test();
  expect(bypass.rows[0].ok).toBe(true);
  expect(task.accept(bypass)).toBe(false);
});

it('D35 rechecks all pairs and rejects losing the local control or serving another page', () => {
  const task = detours('D35', 'guided', 0);
  const disconnected = task.test();
  expect(disconnected.rows.map((row) => row.ok)).toEqual([false, true, false, true, false, false]);
  expect(task.edit('cut-north-west')).toBe(false);
  expect(task.edit('join-campus')).toBe(true);
  expect(task.edit('cut-north-west')).toBe(false);
  const scheduler = task.scene.network.scheduler;
  scheduler.schedule(20100, () => scheduler.onLimitReached?.('interrupted page'));
  expect(task.test().interrupted).toBe(true);
  expect(task.edit('cut-north-west')).toBe(false);
  const before = task.test();
  expect(task.compared).toBe(true);
  expect(before.rows.every((row) => row.ok)).toBe(true);
  expect(before.rows.map((row) => row.label)).toEqual([
    'North desk → West desk',
    'North desk → East desk',
    'East desk → West desk',
    'East desk → East partner',
    'North desk → 192.168.20.10',
    'East desk → 192.168.20.10',
  ]);
  expect(task.edit('cut-north-west')).toBe(true);
  expect(task.accept(task.test())).toBe(true);
  const page = pc(task.scene, 'H2').httpServer!;
  page.body = 'Wrong content';
  const wrongPage = task.test();
  expect(wrongPage.rows.map((row) => row.ok)).toEqual([true, true, true, true, false, false]);
  expect(task.accept(wrongPage)).toBe(false);
  page.body = 'West lesson page';
  task.scene.network.disconnect(cable(task.scene, 'LOCAL', 'S2')!.id);
  const lostControl = task.test();
  expect(lostControl.rows.map((row) => row.ok)).toEqual([true, true, true, false, true, true]);
  expect(task.accept(lostControl)).toBe(false);
});

it('D35 changes the link to close and the school serving the page in the first independent case', () => {
  const task = detours('D35', 'a', 0);
  task.test();
  expect(task.edit('join-campus')).toBe(true);
  const before = task.test();
  expect(before.rows[0].detail).toContain('next stop West router');
  expect(before.rows.slice(-2).map((row) => row.detail)).toEqual(['North lesson page', 'North lesson page']);
  expect(task.edit('cut-east-west')).toBe(true);
  const after = task.test();
  expect(after.rows[0].detail).toContain('next stop North router');
  expect(task.accept(after)).toBe(true);
});
