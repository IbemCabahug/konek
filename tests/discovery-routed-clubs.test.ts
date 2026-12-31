import { expect, it } from 'vitest';
import { L3SwitchDevice, SwitchDevice } from '../src/engine';
import { ip, pc } from '../src/discovery/investigation';
import { routedClubs } from '../src/discovery/routedClubs';
import { cable } from '../src/discovery/scenes';

it('D29 needs the tagged link, both live door addresses and a reply across groups', () => {
  const task = routedClubs('D29', 'guided', 0);
  const start = task.test();
  expect(start.rows.map((row) => row.ok)).toEqual([true, false, false, false, false]);
  expect(task.edit('tag-link')).toBe(true);
  expect(task.accept(start)).toBe(false);
  expect(task.accept(task.test())).toBe(false);
  expect(task.edit('gateway-music')).toBe(true);
  const pass = task.test();
  expect(task.accept(pass)).toBe(true);
  expect(
    pass.rows[1]
      .trip!.events.filter((e) => e.deviceId === 'R1' && e.action === 'forward')
      .map((e) => e.iface),
  ).toEqual(['g0/0.20', 'g0/0.10']);

  const sw = task.scene.network.devices.get('S1') as SwitchDevice;
  for (const port of sw.interfaces) sw.setAccessVlan(port.name, 10);
  sw.setPortMode('p3', 'access');
  expect(task.accept(task.test())).toBe(false);
});

it('D29 rejects a wrong gateway tag, address or broken local control', () => {
  const fault = [
    (task: ReturnType<typeof routedClubs>) => pc(task.scene, 'R1').setSubinterfaceVlan('g0/0.20', 21),
    (task: ReturnType<typeof routedClubs>) => pc(task.scene, 'R1').setIp('g0/0.20', ip('192.168.20.2'), 24),
    (task: ReturnType<typeof routedClubs>) =>
      task.scene.network.disconnect(cable(task.scene, 'H3', 'S1')!.id),
  ];
  for (const breakPath of fault) {
    const task = routedClubs('D29', 'guided', 0);
    task.test();
    task.edit('tag-link');
    task.edit('gateway-music');
    expect(task.accept(task.test())).toBe(true);
    breakPath(task);
    expect(task.accept(task.test())).toBe(false);
  }
});

it('D30 requires two page visits, two assigned groups and a live local partner', () => {
  const task = routedClubs('D30', 'guided', 0);
  task.test();
  expect(task.compared).toBe(true);
  expect(task.edit('gateway-music')).toBe(true);
  expect(task.edit('gateway-art')).toBe(true);
  expect(task.accept(task.test())).toBe(false);
  expect(task.edit('place-music')).toBe(true);
  const pass = task.test();
  expect(task.accept(pass)).toBe(true);
  expect(pass.rows[1].detail).toContain('via routing switch');
  expect(pass.rows[2].detail).toContain('same group');

  const sw = task.scene.network.devices.get('L3SW1') as L3SwitchDevice;
  sw.ipRoutingEnabled = false;
  expect(task.accept(task.test())).toBe(false);
  sw.ipRoutingEnabled = true;
  pc(task.scene, 'LIB').httpServer!.body = 'Different page';
  const wrongContent = task.test();
  expect(wrongContent.rows.map((row) => row.ok)).toEqual([true, false, false, true, true]);
  expect(task.accept(wrongContent)).toBe(false);
});

it('D30 moves the library for independent practice and changes the group size', () => {
  const a = routedClubs('D30', 'a', 0);
  const b = routedClubs('D30', 'b', 0);
  expect(a.status()).toContain('Music · 3 desks · group 22 · sockets assigned');
  expect(a.status()).toContain('Art · 1 desks · group 12 · library here · sockets need a group');
  expect(b.status()).toContain('Art · 2 desks · group 14 · library here · sockets assigned');
});
