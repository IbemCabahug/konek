import { expect, it } from 'vitest';
import type { SwitchDevice } from '../src/engine';
import { edge } from '../src/discovery/edge';
import { ip, pc } from '../src/discovery/investigation';
import { cable } from '../src/discovery/scenes';

it('D38 gets both outside pages with one address and returns each reply to the correct desk', () => {
  const task = edge('D38', 'guided', 0);
  const before = task.test();
  expect(before.rows.map((row) => row.ok)).toEqual([true, false, false]);
  expect(before.rows[1].detail).toContain('Outside saw 192.168.10.10');
  expect(before.rows[2].detail).toContain('Outside saw 192.168.10.20');
  expect(task.edit('share-address')).toBe(true);
  expect(task.accept(before)).toBe(false);
  const after = task.test();
  expect(task.accept(after)).toBe(true);
  expect(after.rows.slice(1).map((row) => row.detail)).toEqual([
    'Inside 192.168.10.10 → outside 203.0.113.1 · Page returned to Art desk',
    'Inside 192.168.10.20 → outside 203.0.113.1 · Page returned to Science desk',
  ]);
  expect(task.accept(task.test())).toBe(true);
});

it('D38 refuses untranslated success and requires the expected content for both visits', () => {
  const task = edge('D38', 'guided', 0);
  task.test();
  task.edit('share-address');
  expect(task.accept(task.test())).toBe(true);
  pc(task.scene, 'SRV2').httpServer!.body = 'Wrong page';
  expect(task.test().rows.map((row) => row.ok)).toEqual([true, true, false]);
  pc(task.scene, 'SRV2').httpServer!.body = 'Weather page';
  const isp = pc(task.scene, 'ISP');
  expect(isp.addRoute(ip('192.168.10.0'), 24, ip('203.0.113.1'))).toBeNull();
  pc(task.scene, 'R1').disableNatOverload('g0/1');
  const shortcut = task.test();
  expect(
    shortcut.rows
      .slice(1)
      .every((row) => row.detail.includes('Page opened without verified address sharing')),
  ).toBe(true);
  expect(task.accept(shortcut)).toBe(false);
});

it('D39 observes a device violation, preserves the nearby service and requires recovery', () => {
  const task = edge('D39', 'guided', 0);
  expect(task.test().rows.map((row) => row.ok)).toEqual([true, true]);
  expect(task.edit('reserve-socket')).toBe(true);
  expect(task.edit('swap-device')).toBe(false);
  expect(task.test().rows.map((row) => row.ok)).toEqual([true, true, true]);
  expect(task.edit('swap-device')).toBe(true);
  expect(task.edit('restore-device')).toBe(false);
  const violation = task.test();
  expect(violation.rows.map((row) => row.ok)).toEqual([false, true, false]);
  expect(violation.rows[2].detail).toBe('Recorded a violation · socket closed');
  expect(task.test().rows[2].detail).toBe(violation.rows[2].detail);
  const sw = task.scene.network.devices.get('S1') as SwitchDevice;
  expect(sw.getPortSecurity('p1')).toMatchObject({ enabled: true, maxMacs: 1, errDisabled: true });
  expect(task.edit('restore-device')).toBe(true);
  expect(task.accept(task.test())).toBe(false);
  expect(task.edit('reopen-socket')).toBe(true);
  expect(task.accept(violation)).toBe(false);
  expect(task.accept(task.test())).toBe(true);
  task.scene.network.disconnect(cable(task.scene, 'H2', 'S1')!.id);
  expect(task.accept(task.test())).toBe(false);
});

it('D39 repeats an interrupted socket comparison before accepting the violation', () => {
  const task = edge('D39', 'guided', 0);
  task.test();
  task.edit('reserve-socket');
  const scheduler = task.scene.network.scheduler;
  const interruptControl = () => {
    scheduler.schedule(5100, () => scheduler.onLimitReached?.('interrupted control'));
    expect(task.test().interrupted).toBe(true);
  };
  interruptControl();
  expect(task.edit('swap-device')).toBe(false);
  task.test();
  expect(task.edit('swap-device')).toBe(true);
  interruptControl();
  expect(task.edit('restore-device')).toBe(false);
  expect(task.edit('retry-swap')).toBe(true);
  task.test();
  expect(task.edit('swap-device')).toBe(true);
  task.test();
  expect(task.edit('restore-device')).toBe(true);
  expect(task.edit('reopen-socket')).toBe(true);
  expect(task.accept(task.test())).toBe(true);
});

it('D39 cannot count a spare tablet that fails because its cable is disconnected', () => {
  const task = edge('D39', 'a', 0);
  expect(task.status()).toContain('Socket p2 · Class camera · no limit');
  task.test();
  task.edit('reserve-socket');
  task.test();
  task.edit('swap-device');
  task.scene.network.disconnect(cable(task.scene, 'EXTRA', 'S1')!.id);
  const disconnected = task.test();
  expect(disconnected.rows[0].ok).toBe(false);
  expect(disconnected.rows[1].ok).toBe(true);
  expect(task.edit('restore-device')).toBe(false);
  expect(task.accept(disconnected)).toBe(false);
});
