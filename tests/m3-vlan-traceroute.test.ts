import { describe, expect, it } from 'vitest';
import {
  IpDevice,
  Network,
  SwitchDevice,
  createDevice,
  parseAndRestoreProject,
  parseIp,
  serializeNetwork,
  type IcmpEvent,
} from '../src/engine';
import { HostCliSession, IosCliSession } from '../src/commands';
import { ALL_LABS, buildBaseTopology, buildLabNetwork, gradeLab } from '../src/labs';

const ip = (s: string) => parseIp(s)!;

function runCli(cli: { exec: (line: string, io: { write: (s: string) => void }, done: () => void) => unknown }, net: Network, lines: string[]): string {
  let out = '';
  for (const line of lines) {
    let finished = false;
    cli.exec(line, { write: (s) => (out += s) }, () => {
      finished = true;
    });
    if (!finished) {
      net.scheduler.advanceTo(net.scheduler.now + 20_000);
    }
  }
  return out;
}

function pingOnce(net: Network, src: IpDevice, dst: number): boolean {
  const evs: IcmpEvent[] = [];
  const id = src.allocIcmpId();
  src.onIcmp(id, (e) => evs.push(e));
  const err = src.sendEcho(dst, id, 1);
  if (err) {
    src.offIcmp(id);
    return false;
  }
  net.scheduler.advanceTo(net.scheduler.now + 8_000);
  src.offIcmp(id);
  return evs.some((e) => e.type === 'reply');
}

describe('M3 Slice 3A: Traceroute, 802.1Q VLANs, Trunks & Router-on-a-Stick', () => {
  it('traces 3 ordered hops across Topology C and reports timeout on missing return route', () => {
    const { network } = buildBaseTopology('C');
    const h1 = network.devices.get('H1') as IpDevice;
    const h1Cli = new HostCliSession(h1);

    const okOut = runCli(h1Cli, network, ['tracert -m 6 192.168.20.20']);
    expect(okOut).toContain('1   192.168.10.1');
    expect(okOut).toContain('2   10.0.0.2');
    expect(okOut).toContain('3   192.168.20.20');
    expect(okOut).toContain('Trace complete.');

    // Remove R2 return route -> Hop 1 (R1) still replies, Hop 2/destination stalls with *
    (network.devices.get('R2') as IpDevice).delRoute(ip('192.168.10.0'), 24);
    const brokenOut = runCli(h1Cli, network, ['tracert -m 3 192.168.20.20']);
    expect(brokenOut).toContain('1   192.168.10.1');
    expect(brokenOut).toContain('Request timed out.');
    expect(brokenOut).not.toContain('Trace complete.');

    // Router CLI also supports traceroute
    const r1Cli = new IosCliSession(network.devices.get('R1')!);
    const rOut = runCli(r1Cli, network, ['traceroute -m 4 10.0.0.2']);
    expect(rOut).toContain('1   10.0.0.2');
    expect(rOut).toContain('Trace complete.');
  });

  it('enforces IEEE 802.1Q trunk allowed lists and native VLANs across switches', () => {
    const net = new Network();
    const h1 = createDevice(net, 'host', { id: 'H1', name: 'H1' }) as IpDevice;
    const h2 = createDevice(net, 'host', { id: 'H2', name: 'H2' }) as IpDevice;
    const h3 = createDevice(net, 'host', { id: 'H3', name: 'H3' }) as IpDevice;
    const h4 = createDevice(net, 'host', { id: 'H4', name: 'H4' }) as IpDevice;
    const s1 = createDevice(net, 'switch', { id: 'S1', name: 'S1' }) as SwitchDevice;
    const s2 = createDevice(net, 'switch', { id: 'S2', name: 'S2' }) as SwitchDevice;

    h1.setIp('eth0', ip('192.168.10.11'), 24);
    h2.setIp('eth0', ip('192.168.10.12'), 24);
    h3.setIp('eth0', ip('192.168.20.13'), 24);
    h4.setIp('eth0', ip('192.168.20.14'), 24);

    net.connect('H1', 'S1', { aIface: 'eth0', bIface: 'p1' });
    net.connect('H3', 'S1', { aIface: 'eth0', bIface: 'p2' });
    net.connect('S1', 'S2', { aIface: 'p3', bIface: 'p3' });
    net.connect('S2', 'H2', { aIface: 'p1', bIface: 'eth0' });
    net.connect('S2', 'H4', { aIface: 'p2', bIface: 'eth0' });

    s1.setAccessVlan('p1', 10);
    s1.setAccessVlan('p2', 20);
    s2.setAccessVlan('p1', 10);
    s2.setAccessVlan('p2', 20);

    for (const sw of [s1, s2]) {
      sw.setPortMode('p3', 'trunk');
      sw.setTrunkNativeVlan('p3', 99);
      sw.setTrunkAllowedVlans('p3', [10]);
    }

    // VLAN 10 passes across trunk; VLAN 20 is blocked by trunk allowed list
    expect(pingOnce(net, h1, ip('192.168.10.12'))).toBe(true);
    expect(pingOnce(net, h3, ip('192.168.20.14'))).toBe(false);

    // Restoring VLAN 20 to allowed list on both trunks restores reachability
    s1.setTrunkAllowedVlans('p3', [10, 20]);
    s2.setTrunkAllowedVlans('p3', [10, 20]);
    expect(pingOnce(net, h3, ip('192.168.20.14'))).toBe(true);
  });

  it('configures Router-on-a-Stick via IOS CLI and preserves state through serialization', () => {
    const { network, positions } = buildBaseTopology('ROAS');
    const s1 = network.devices.get('S1') as SwitchDevice;
    const r1 = network.devices.get('R1') as IpDevice;
    const s1Cli = new IosCliSession(s1);
    const r1Cli = new IosCliSession(r1);

    runCli(s1Cli, network, [
      'enable',
      'configure terminal',
      'vlan 10',
      'vlan 20',
      'interface p1',
      'switchport access vlan 10',
      'interface p2',
      'switchport access vlan 20',
      'interface p3',
      'switchport mode trunk',
      'switchport trunk allowed vlan 10,20',
      'end',
    ]);

    const showVlan = runCli(s1Cli, network, ['show vlan brief', 'show interfaces trunk']);
    expect(showVlan).toContain('VLAN0010');
    expect(showVlan).toContain('p3          on          802.1q         1            10,20');

    runCli(r1Cli, network, [
      'enable',
      'configure terminal',
      'interface g0/0.10',
      'encapsulation dot1q 10',
      'ip address 192.168.10.1 255.255.255.0',
      'interface g0/0.20',
      'encapsulation dot1q 20',
      'ip address 192.168.20.1 255.255.255.0',
      'end',
    ]);

    const h1 = network.devices.get('H1') as IpDevice;
    expect(pingOnce(network, h1, ip('192.168.20.20'))).toBe(true);

    // Wrong dot1Q tag breaks inter-VLAN routing
    r1.setSubinterfaceVlan('g0/0.20', 30);
    expect(pingOnce(network, h1, ip('192.168.20.20'))).toBe(false);
    r1.setSubinterfaceVlan('g0/0.20', 20);
    expect(pingOnce(network, h1, ip('192.168.20.20'))).toBe(true);

    // Serialization round-trip preserves switch trunks + router dot1Q subinterfaces
    const jsonText = JSON.stringify(serializeNetwork(network, positions));
    const restored = parseAndRestoreProject(jsonText).network;
    const restoredH1 = restored.devices.get('H1') as IpDevice;
    expect(pingOnce(restored, restoredH1, ip('192.168.20.20'))).toBe(true);
  });

  it('grades M3 labs L06, L07, and L08 from failing baseline to full pass', () => {
    // L06: Access VLAN isolation
    {
      const { lab, network } = buildLabNetwork('L06');
      expect(gradeLab(network, lab).allPassed).toBe(false);
      const s1 = network.devices.get('S1') as SwitchDevice;
      s1.setAccessVlan('p1', 10);
      s1.setAccessVlan('p2', 10);
      s1.setAccessVlan('p3', 20);
      expect(gradeLab(network, lab).allPassed).toBe(true);
    }

    // L07: 802.1Q trunk + Router-on-a-Stick
    {
      const { lab, network } = buildLabNetwork('L07');
      expect(gradeLab(network, lab).allPassed).toBe(false);
      const s1 = network.devices.get('S1') as SwitchDevice;
      s1.setPortMode('p3', 'trunk');
      s1.setTrunkAllowedVlans('p3', [10, 20]);
      const r1 = network.devices.get('R1') as IpDevice;
      r1.ensureSubinterface('g0/0.10');
      r1.setSubinterfaceVlan('g0/0.10', 10);
      r1.setIp('g0/0.10', ip('192.168.10.1'), 24);
      r1.ensureSubinterface('g0/0.20');
      r1.setSubinterfaceVlan('g0/0.20', 20);
      r1.setIp('g0/0.20', ip('192.168.20.1'), 24);
      expect(gradeLab(network, lab).allPassed).toBe(true);
    }

    // L08: Traceroute fault isolation & repair
    {
      const { lab, network } = buildLabNetwork('L08');
      expect(gradeLab(network, lab).allPassed).toBe(false);
      const r2 = network.devices.get('R2') as IpDevice;
      r2.addRoute(ip('192.168.10.0'), 24, ip('10.0.0.1'));
      expect(gradeLab(network, lab).allPassed).toBe(true);
    }

    expect(ALL_LABS.length).toBeGreaterThanOrEqual(8);
  });
});
