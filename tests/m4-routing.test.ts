import { describe, expect, it } from 'vitest';
import {
  IpDevice,
  Network,
  createDevice,
  parseAndRestoreProject,
  parseIp,
  serializeNetwork,
  type IcmpEvent,
} from '../src/engine';
import { IosCliSession } from '../src/commands';
import { buildBaseTopology, buildLabNetwork, gradeLab } from '../src/labs';

const ip = (s: string) => parseIp(s)!;

function runCli(cli: IosCliSession, net: Network, lines: string[]): string {
  let out = '';
  for (const line of lines) {
    let finished = false;
    cli.exec(line, { write: (s) => (out += s) }, () => {
      finished = true;
    });
    if (!finished) {
      net.scheduler.advanceTo(net.scheduler.now + 10_000);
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

describe('M4 Slice 4B: RIPv2 & Single-Area OSPF Dynamic Routing', () => {
  it('converges L13 via RIPv2 and passes grading', () => {
    const { lab, network } = buildLabNetwork('L13');
    expect(gradeLab(network, lab).allPassed).toBe(false);

    const r1 = network.devices.get('R1') as IpDevice;
    const r2 = network.devices.get('R2') as IpDevice;
    const h1 = network.devices.get('H1') as IpDevice;
    const h2 = network.devices.get('H2') as IpDevice;

    runCli(new IosCliSession(r1), network, ['enable', 'conf t', 'router rip']);
    runCli(new IosCliSession(r2), network, ['enable', 'conf t', 'router rip']);
    network.scheduler.advanceTo(network.scheduler.now + 10_000);

    const routeOut = runCli(new IosCliSession(r1), network, ['enable', 'show ip route', 'show ip protocols']);
    expect(routeOut).toContain('R    192.168.20.0/24 [120/2]');
    expect(routeOut).toContain('Routing Protocol is "rip v2"');
    expect(pingOnce(network, h1, ip('192.168.20.20'))).toBe(true);
    expect(pingOnce(network, h2, ip('192.168.10.10'))).toBe(true);
    expect(gradeLab(network, lab).allPassed).toBe(true);
  });

  it('converges OSPF Area 0 on L14, fails over via R2 on link cut, and restores cleanly', () => {
    const { lab, network } = buildLabNetwork('L14');
    expect(gradeLab(network, lab).allPassed).toBe(false);

    const r1 = network.devices.get('R1') as IpDevice;
    const h1 = network.devices.get('H1') as IpDevice;
    const h2 = network.devices.get('H2') as IpDevice;
    const r1Cli = new IosCliSession(r1);

    runCli(r1Cli, network, ['enable', 'conf t', 'router ospf 1', 'end']);
    network.scheduler.advanceTo(network.scheduler.now + 8_000);

    const nbrOut = runCli(r1Cli, network, ['show ip ospf neighbor', 'show ip route']);
    expect(nbrOut).toContain('2.2.2.2');
    expect(nbrOut).toContain('3.3.3.3');
    expect(nbrOut).toContain('FULL');
    expect(nbrOut).toContain('O    192.168.20.0/24 [110/20] via 10.0.13.2, g0/2');
    expect(pingOnce(network, h1, ip('192.168.20.20'))).toBe(true);
    expect(gradeLab(network, lab).allPassed).toBe(true);

    // Cut direct R1 <-> R3 link and verify OSPF automatically fails over via R2 (cost 30, 10.0.12.2)
    network.disconnect('R1:g0/2-R3:g0/2');
    network.scheduler.advanceTo(network.scheduler.now + 8_000);

    const afterCut = runCli(r1Cli, network, ['show ip route']);
    expect(afterCut).toContain('O    192.168.20.0/24 [110/30] via 10.0.12.2, g0/1');
    expect(pingOnce(network, h1, ip('192.168.20.20'))).toBe(true);
    expect(pingOnce(network, h2, ip('192.168.10.10'))).toBe(true);

    // Save/restore preserves OSPF settings
    const raw = JSON.stringify(serializeNetwork(network));
    const restored = parseAndRestoreProject(raw);
    restored.network.scheduler.advanceTo(restored.network.scheduler.now + 8_000);
    const rr1 = restored.network.devices.get('R1') as IpDevice;
    const rh1 = restored.network.devices.get('H1') as IpDevice;
    expect(rr1.ospfEnabled).toBe(true);
    expect(pingOnce(restored.network, rh1, ip('192.168.20.20'))).toBe(true);
  });

  it('prefers OSPF (AD 110) over RIP (AD 120) for identical prefixes', () => {
    const net = new Network();
    const r1 = createDevice(net, 'router', { id: 'R1', name: 'R1' }) as IpDevice;
    const r2 = createDevice(net, 'router', { id: 'R2', name: 'R2' }) as IpDevice;
    const r3 = createDevice(net, 'router', { id: 'R3', name: 'R3' }) as IpDevice;
    r1.ospfRouterId = '1.1.1.1';
    r2.ospfRouterId = '2.2.2.2';
    r3.ospfRouterId = '3.3.3.3';

    r1.setIp('g0/0', ip('10.0.12.1'), 30);
    r2.setIp('g0/0', ip('10.0.12.2'), 30);
    r1.setIp('g0/1', ip('10.0.13.1'), 30);
    r3.setIp('g0/1', ip('10.0.13.2'), 30);
    r3.setIp('g0/0', ip('172.16.99.1'), 24);
    r2.setIp('g0/1', ip('172.16.99.2'), 24);

    createDevice(net, 'switch', { id: 'S2', name: 'S2' });
    createDevice(net, 'switch', { id: 'S3', name: 'S3' });
    net.connect('R1', 'R2', { aIface: 'g0/0', bIface: 'g0/0' });
    net.connect('R1', 'R3', { aIface: 'g0/1', bIface: 'g0/1' });
    net.connect('R2', 'S2', { aIface: 'g0/1', bIface: 'p1' });
    net.connect('R3', 'S3', { aIface: 'g0/0', bIface: 'p1' });

    // RIP between R1 and R2; OSPF between R1 and R3
    r1.enableRip(true);
    r2.enableRip(true);
    r1.enableOspf(true, 0);
    r3.enableOspf(true, 0);
    net.scheduler.advanceTo(net.scheduler.now + 10_000);

    const best = r1.lookupRoute(ip('172.16.99.55'));
    expect(best?.kind).toBe('ospf');
    expect(best?.ifaceName).toBe('g0/1');
  });

  it('keeps unused OSPF_TRI helper clean under buildBaseTopology', () => {
    const built = buildBaseTopology('OSPF_TRI');
    expect(built.network.devices.size).toBe(5);
  });
});
