import { describe, expect, it } from 'vitest';
import {
  Host,
  L3SwitchDevice,
  Network,
  createDevice,
  parseIp,
  restoreNetwork,
  serializeNetwork,
} from '../src/engine';
import { IosCliSession } from '../src/commands';
import { runPingCommand } from '../src/commands/ping-runner';
import { buildLabNetwork, gradeLab } from '../src/labs';

const ip = (s: string) => parseIp(s)!;

function runCliLines(session: IosCliSession, lines: string[]): string {
  let out = '';
  const io = { write: (s: string) => { out += s; } };
  for (const line of lines) {
    session.exec(line, io, () => {});
  }
  return out;
}

describe('Layer 3 Multilayer Switch & SVI Routing (L3SwitchDevice + L24)', () => {
  it('blocks inter-VLAN traffic until ip routing is enabled, then forwards across SVIs', () => {
    const net = new Network();
    const l3 = createDevice(net, 'l3switch', { id: 'L3SW1', name: 'L3SW1' }) as L3SwitchDevice;
    const h1 = createDevice(net, 'host', { id: 'H1', name: 'H1' }) as Host;
    const h2 = createDevice(net, 'host', { id: 'H2', name: 'H2' }) as Host;

    h1.setIp('eth0', ip('192.168.10.10'), 24);
    h2.setIp('eth0', ip('192.168.20.20'), 24);

    l3.setAccessVlan('p1', 10);
    l3.setAccessVlan('p2', 20);
    l3.setSvi(10, { addr: ip('192.168.10.1'), prefix: 24 }, true);
    l3.setSvi(20, { addr: ip('192.168.20.1'), prefix: 24 }, true);

    net.connect('H1', 'L3SW1', { aIface: 'eth0', bIface: 'p1' });
    net.connect('L3SW1', 'H2', { aIface: 'p2', bIface: 'eth0' });

    expect(h1.addRoute(0, 0, ip('192.168.10.1'))).toBeNull();
    expect(h2.addRoute(0, 0, ip('192.168.20.1'))).toBeNull();

    // 1) ipRoutingEnabled === false -> inter-VLAN ping fails with drop trace
    let done = false;
    let out = '';
    runPingCommand(h1, ['-c', '1', '192.168.20.20'], (s) => { out += s; }, () => { done = true; });
    net.scheduler.advanceTo(net.scheduler.now + 3000);
    expect(done).toBe(true);
    expect(out).toContain('0 received');
    expect(net.traceLog.some((t) => t.deviceId === 'L3SW1' && t.action === 'drop')).toBe(true);

    // 2) Enable ip routing -> H1 can ping its SVI gateway AND H2 in VLAN 20
    l3.ipRoutingEnabled = true;
    net.clearTrace();

    let sviOut = '';
    runPingCommand(h1, ['-c', '1', '192.168.10.1'], (s) => { sviOut += s; }, () => {});
    net.scheduler.advanceTo(net.scheduler.now + 3000);
    expect(sviOut).toContain('1 received');

    let routedOut = '';
    runPingCommand(h1, ['-c', '1', '192.168.20.20'], (s) => { routedOut += s; }, () => {});
    net.scheduler.advanceTo(net.scheduler.now + 3000);
    expect(routedOut).toContain('1 received');
    expect(net.traceLog.some((t) => t.deviceId === 'L3SW1' && t.action === 'forward')).toBe(true);
  });

  it('supports static routes, serialization round-trip, and IOS CLI commands + reload', () => {
    const net = new Network();
    const l3 = createDevice(net, 'l3switch', { id: 'L3SW1', name: 'L3SW1' }) as L3SwitchDevice;
    const h1 = createDevice(net, 'host', { id: 'H1', name: 'H1' }) as Host;
    l3.setAccessVlan('p1', 10);
    net.connect('H1', 'L3SW1', { aIface: 'eth0', bIface: 'p1' });

    const cli = new IosCliSession(l3);
    const out = runCliLines(cli, [
      'enable',
      'configure terminal',
      'ip routing',
      'interface vlan 10',
      'ip address 192.168.10.1 255.255.255.0',
      'exit',
      'ip route 10.99.0.0 255.255.255.0 192.168.10.254',
      'end',
      'show ip interface brief',
      'show ip route',
      'write memory',
    ]);

    expect(out).toContain('Vlan10');
    expect(out).toContain('192.168.10.0/24 is directly connected, Vlan10');
    expect(out).toContain('S    10.99.0.0/24 via 192.168.10.254');

    const route = l3.lookupRoute(ip('10.99.0.42'));
    expect(route?.kind).toBe('static');
    expect(route?.vlanId).toBe(10);

    // Round-trip save & restore
    const snap = serializeNetwork(net, { L3SW1: { x: 100, y: 100 }, H1: { x: 20, y: 100 } });
    const restored = restoreNetwork(snap);
    const rL3 = restored.network.devices.get('L3SW1') as L3SwitchDevice;
    expect(rL3).toBeInstanceOf(L3SwitchDevice);
    expect(rL3.ipRoutingEnabled).toBe(true);
    expect(rL3.getSvi(10)?.ip?.addr).toBe(ip('192.168.10.1'));
    expect(rL3.staticRoutes.length).toBe(1);

    // Mutate and reload from startup-config
    rL3.ipRoutingEnabled = false;
    rL3.deleteSvi(10);
    rL3.delStaticRoute(ip('10.99.0.0'), 24);
    const rCli = new IosCliSession(rL3);
    runCliLines(rCli, ['enable', 'reload']);
    expect(rL3.ipRoutingEnabled).toBe(true);
    expect(rL3.getSvi(10)?.ip?.addr).toBe(ip('192.168.10.1'));
    expect(rL3.staticRoutes.length).toBe(1);
    expect(h1.interfaces.length).toBeGreaterThan(0);
  });

  it('grades Lab L24 accurately from failing baseline to solved 4/4 pass', () => {
    const { lab, network } = buildLabNetwork('L24');
    const initial = gradeLab(network, lab);
    expect(initial.allPassed).toBe(false);
    expect(initial.totalCount).toBe(4);

    const l3 = network.devices.get('L3SW1') as L3SwitchDevice;
    const cli = new IosCliSession(l3);
    runCliLines(cli, [
      'enable',
      'conf t',
      'ip routing',
      'interface vlan 10',
      'ip address 192.168.10.1 255.255.255.0',
      'interface vlan 20',
      'ip address 192.168.20.1 255.255.255.0',
      'end',
    ]);

    const solved = gradeLab(network, lab);
    expect(solved.allPassed).toBe(true);
    expect(solved.passedCount).toBe(4);
  });
});
