import { expect, it } from 'vitest';
import { buildSchools } from '../src/discovery/buildSchools';
import { ip, pc } from '../src/discovery/investigation';
import { cable } from '../src/discovery/scenes';

it('D47 opens the exact named page on both paths and rejects a static address substituted for the lease', () => {
  const work = buildSchools('D47', 'guided', 0);
  const before = work.test();
  expect(before.rows.map((row) => row.ok)).toEqual([true, false, false]);
  expect(work.edit('wire-class')).toBe(true);
  expect(work.edit('join-wifi')).toBe(true);
  expect(work.accept(work.test())).toBe(false);
  expect(work.edit('lease')).toBe(true);
  const ready = work.test();
  expect(work.accept(before)).toBe(false);
  expect(work.accept(ready), JSON.stringify(ready.rows.map((row) => row.detail))).toBe(true);
  expect(ready.rows.map((row) => row.detail)).toEqual([
    'Reply',
    '192.168.20.50',
    'Reading list · library.test',
    '192.168.20.50',
    'Reading list · library.test',
  ]);
  const mobile = pc(work.scene, 'LAPTOP1');
  expect(mobile.dhcpBinding?.serverIp).toBe(ip('192.168.10.1'));
  mobile.dhcpBinding = null;
  const staticAddress = work.test();
  expect(staticAddress.rows.every((row) => row.ok)).toBe(true);
  expect(work.accept(staticAddress)).toBe(false);
});

it('D47 independent practice swaps devices and rejects a correct page on only one path', () => {
  const work = buildSchools('D47', 'a', 0);
  expect(work.task).toContain('school-library-1.test');
  work.test();
  expect(work.edit('join-wifi')).toBe(true);
  expect(work.edit('lease')).toBe(true);
  expect(pc(work.scene, 'PC1').dhcpBinding?.port).toBe('wlan0');
  expect(work.accept(work.test())).toBe(false);
  expect(work.edit('wire-class')).toBe(true);
  expect(work.accept(work.test())).toBe(true);
  work.scene.network.disconnect(cable(work.scene, 'AP1', 'S1')!.id);
  expect(work.accept(work.test())).toBe(false);
});

it('D48 observes an arrived request, the missing return route, and a fresh reply in both directions', () => {
  const work = buildSchools('D48', 'guided', 0);
  const start = work.test();
  expect(start.rows.map((row) => row.ok)).toEqual([true, true, false, false, false]);
  expect(work.edit('connect-branch')).toBe(true);
  expect(work.edit('restore-route')).toBe(false);
  const partial = work.test();
  expect(work.accept(partial)).toBe(false);
  expect(partial.rows[2].detail).toBe('Message arrived · reply had no route back');
  expect(work.edit('restore-route')).toBe(true);
  const ready = work.test();
  expect(work.accept(partial)).toBe(false);
  expect(work.accept(ready), JSON.stringify(ready.rows.map((row) => row.detail))).toBe(true);
  expect(ready.rows.at(-1)?.detail).toBe('Main library · main-library.test');
  work.scene.network.disconnect(cable(work.scene, 'PARTNER', 'S1')!.id);
  expect(work.accept(work.test())).toBe(false);
});

it('D48 independent practice brings the library to the branch and diagnoses the reverse fault', () => {
  const work = buildSchools('D48', 'a', 0);
  expect(work.status()).toContain('Library site · Branch school');
  work.test();
  expect(work.edit('connect-branch')).toBe(true);
  const partial = work.test();
  expect(partial.rows[3].detail).toBe('Message arrived · reply had no route back');
  expect(work.edit('restore-route')).toBe(true);
  expect(work.accept(work.test())).toBe(true);
  pc(work.scene, 'PARTNER').httpServer!.body = 'Different page';
  expect(work.accept(work.test())).toBe(false);
});
