import { expect, it } from 'vitest';
import {
  IpDevice,
  parseIp,
  parseIpv6,
  type IcmpEvent,
  type Icmpv6Event,
  type SwitchDevice,
} from '../src/engine';
import { pc } from '../src/discovery/investigation';
import { ring } from '../src/discovery/ring';
import { cable } from '../src/discovery/scenes';
import { buildBaseTopology } from '../src/labs/catalog';

const readings = (report: ReturnType<ReturnType<typeof ring>['test']>) =>
  JSON.stringify(
    report.rows.map((row) => [
      row.ok,
      row.detail,
      row.trip?.transfers
        .filter((hop) => hop.kind === 'icmp')
        .map((hop) => [hop.fromDeviceId, hop.toDeviceId]),
    ]),
  );

it('carries IPv4 and IPv6 across the actual STP ring and recovers both over the standby link', () => {
  const { network } = buildBaseTopology('STP_RING');
  const visitor = network.devices.get('H1') as IpDevice;
  const library = network.devices.get('H2') as IpDevice;
  const s1 = network.devices.get('S1') as SwitchDevice;
  const backup = s1.getInterface('p1')!.link!;
  expect(visitor.setIpv6('eth0', parseIpv6('2001:db8:1::1')!, 64)).toBeNull();
  expect(library.setIpv6('eth0', parseIpv6('2001:db8:1::2')!, 64)).toBeNull();
  network.scheduler.advanceTo(network.now + 10_000);
  function check(afterCut: boolean) {
    const trace: string[] = [];
    network.onWireTransfer = (hop) => {
      if (hop.kind === 'icmp') trace.push(hop.linkId);
    };
    const ipv4: IcmpEvent[] = [];
    const ipv6: Icmpv6Event[] = [];
    const id4 = visitor.allocIcmpId();
    visitor.onIcmp(id4, (event) => ipv4.push(event));
    expect(visitor.sendEcho(parseIp('192.168.10.20')!, id4, 1)).toBeNull();
    network.scheduler.advanceTo(network.now + 5000);
    visitor.offIcmp(id4);
    expect(ipv4.some((event) => event.type === 'reply')).toBe(true);
    expect(trace.includes(backup.id)).toBe(afterCut);
    trace.length = 0;
    const id6 = visitor.allocIcmpId();
    visitor.onIcmp6(id6, (event) => ipv6.push(event));
    expect(visitor.sendEcho6(parseIpv6('2001:db8:1::2')!, id6, 1)).toBeNull();
    network.scheduler.advanceTo(network.now + 5000);
    visitor.offIcmp6(id6);
    expect(ipv6.some((event) => event.type === 'reply')).toBe(true);
    expect(trace.includes(backup.id)).toBe(afterCut);
    expect(network.traceLog.some((event) => event.action === 'sim-limit')).toBe(false);
  }
  expect(
    s1.getStpPort('p1').state === 'blocking' ||
      (network.devices.get('S2') as SwitchDevice).getStpPort('p1').state === 'blocking',
  ).toBe(true);
  check(false);
  network.disconnect('S2:p2-S3:p1');
  network.scheduler.advanceTo(network.now + 10_000);
  expect(s1.getStpPort('p1').state).toBe('forwarding');
  expect((network.devices.get('S2') as SwitchDevice).getStpPort('p1').state).toBe('forwarding');
  check(true);
});

it('D44 observes the standby port and requires a fresh detour after a forwarding link goes down', () => {
  const task = ring('D44', 'guided', 0);
  const before = task.test();
  expect(before.rows[2].detail).toBe('Standby · Cedar switch ↔ Maple switch');
  const initialLink = cable(task.scene, 'S2', 'S3')!.id;
  expect(
    before.rows[0].trip?.transfers.some((hop) => hop.linkId === initialLink && hop.kind === 'icmp'),
  ).toBe(true);
  const standby = task.choices().find(({ label }) => label === 'Close Cedar switch ↔ Maple switch')!;
  expect(task.edit(standby.key)).toBe(false);
  expect(task.edit('cut-maple-pine')).toBe(true);
  const after = task.test();
  expect(task.accept(before)).toBe(false);
  expect(task.accept(after), readings(after)).toBe(true);
  expect(after.rows[2].detail).toBe('Former standby now carries messages · Cedar switch ↔ Maple switch');
  expect(after.rows[0].trip?.transfers.some((hop) => hop.linkId === initialLink)).toBe(false);
});

it('D45 requires placing the library, observing both original paths, and recovering both families', () => {
  const task = ring('D45', 'guided', 0);
  expect(
    task
      .test()
      .rows.slice(0, 4)
      .map((row) => row.ok),
  ).toEqual([false, false, true, true]);
  expect(task.edit('cut-maple-pine')).toBe(false);
  expect(task.edit('place-library')).toBe(true);
  expect(task.edit('cut-maple-pine')).toBe(false);
  const before = task.test();
  expect(before.rows.slice(0, 2).map((row) => row.trip!.result.protocol)).toEqual(['ICMP', 'ICMPv6']);
  expect(task.accept(before)).toBe(false);
  expect(task.edit('cut-maple-pine'), readings(before)).toBe(true);
  const after = task.test();
  expect(task.accept(after)).toBe(true);
  expect(task.accept(before)).toBe(false);
  expect(after.rows.slice(0, 2).map((row) => row.trip!.result.targetIp)).toEqual([
    '192.168.10.20',
    '2001:db8:1::2',
  ]);
  pc(task.scene, 'H2').setIpv6('eth0', null);
  const oneFamily = task.test();
  expect(oneFamily.rows.slice(0, 2).map((row) => row.ok)).toEqual([true, false]);
  expect(task.accept(oneFamily)).toBe(false);
});

it('D45 independent practice moves the library and changes the root and forwarding link', () => {
  const task = ring('D45', 'a', 0);
  expect(task.status()).toContain('Root switch · Cedar switch');
  expect(task.status()).toContain('Library · Cedar switch · unplugged');
  task.test();
  expect(task.edit('place-library')).toBe(true);
  const before = task.test();
  expect(task.edit('cut-cedar-pine'), readings(before)).toBe(true);
  expect(task.accept(task.test())).toBe(true);
});
