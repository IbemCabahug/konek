import { describe, expect, it } from 'vitest';
import {
  IpDevice,
  Network,
  ServerDevice,
  createDevice,
  parseAndRestoreProject,
  parseIp,
  serializeNetwork,
  type IcmpEvent,
} from '../src/engine';
import { IosCliSession } from '../src/commands';
import { buildLabNetwork, gradeLab } from '../src/labs';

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

describe('M4 Slice 4C: Security ACLs, Firewall & Overload NAT/PAT', () => {
  it('blocks ICMP with firewall ACL while allowing HTTP 200 (L15)', () => {
    const { lab, network } = buildLabNetwork('L15');
    expect(gradeLab(network, lab).allPassed).toBe(false);

    const fw = network.devices.get('FW1') as IpDevice;
    const h1 = network.devices.get('H1') as IpDevice;
    const fwCli = new IosCliSession(fw);

    runCli(fwCli, network, ['enable', 'conf t', 'access-list deny icmp any any', 'end']);
    const aclOut = runCli(fwCli, network, ['show access-lists']);
    expect(aclOut).toContain('icmp drop');

    expect(pingOnce(network, h1, ip('192.168.20.50'))).toBe(false);
    expect(network.traceLog.some((e) => e.protocol === 'firewall' && e.action === 'acl-deny')).toBe(true);

    let httpStatus: number | null = null;
    h1.httpGet(ip('192.168.20.50'), 80, '/', '192.168.20.50', 4_000, (r) => {
      if (r.ok) httpStatus = r.status;
    });
    network.scheduler.advanceTo(network.scheduler.now + 8_000);
    expect(httpStatus).toBe(200);
    expect(gradeLab(network, lab).allPassed).toBe(true);

    // Save/restore preserves ACL rules
    const raw = JSON.stringify(serializeNetwork(network));
    const restored = parseAndRestoreProject(raw);
    const rFw = restored.network.devices.get('FW1') as IpDevice;
    expect(rFw.fw.filter.forward.rules.length).toBe(1);
    expect(gradeLab(restored.network, lab).allPassed).toBe(true);
  });

  it('enables overload NAT/PAT on L16 and handles multi-host port collisions cleanly', () => {
    const { lab, network } = buildLabNetwork('L16');
    const h1 = network.devices.get('H1') as IpDevice;
    const r1 = network.devices.get('R1') as IpDevice;
    expect(pingOnce(network, h1, ip('198.51.100.50'))).toBe(false);
    expect(gradeLab(network, lab).allPassed).toBe(false);

    const r1Cli = new IosCliSession(r1);
    runCli(r1Cli, network, ['enable', 'conf t', 'ip nat inside source overload g0/1 192.168.10.0/24', 'end']);
    expect(pingOnce(network, h1, ip('198.51.100.50'))).toBe(true);
    expect(network.traceLog.some((e) => e.protocol === 'nat' && e.action === 'nat-snat')).toBe(true);
    expect(network.traceLog.some((e) => e.protocol === 'nat' && e.action === 'nat-reply')).toBe(true);

    const natOut = runCli(r1Cli, network, ['show ip nat translations']);
    expect(natOut).toContain('203.0.113.1');
    expect(gradeLab(network, lab).allPassed).toBe(true);

    // Save/restore preserves NAT rules
    const raw = JSON.stringify(serializeNetwork(network));
    const restored = parseAndRestoreProject(raw);
    expect(gradeLab(restored.network, lab).allPassed).toBe(true);
  });

  it('remaps colliding PAT source ports when two LAN hosts access the same server concurrently', () => {
    const net = new Network();
    const h1 = createDevice(net, 'host', { id: 'H1', name: 'H1' }) as IpDevice;
    const h2 = createDevice(net, 'host', { id: 'H2', name: 'H2' }) as IpDevice;
    createDevice(net, 'switch', { id: 'S1', name: 'S1' });
    const r1 = createDevice(net, 'router', { id: 'R1', name: 'R1' }) as IpDevice;
    const isp = createDevice(net, 'router', { id: 'ISP', name: 'ISP' }) as IpDevice;
    const srv = createDevice(net, 'server', { id: 'SRV1', name: 'SRV1' }) as ServerDevice;

    h1.setIp('eth0', ip('192.168.10.10'), 24);
    h2.setIp('eth0', ip('192.168.10.20'), 24);
    r1.setIp('g0/0', ip('192.168.10.1'), 24);
    r1.setIp('g0/1', ip('203.0.113.1'), 30);
    isp.setIp('g0/0', ip('203.0.113.2'), 30);
    isp.setIp('g0/1', ip('198.51.100.1'), 24);
    srv.setIp('eth0', ip('198.51.100.50'), 24);
    srv.httpServer = { enabled: true, port: 80, body: 'ok' };

    net.connect('H1', 'S1', { aIface: 'eth0', bIface: 'p1' });
    net.connect('H2', 'S1', { aIface: 'eth0', bIface: 'p2' });
    net.connect('S1', 'R1', { aIface: 'p3', bIface: 'g0/0' });
    net.connect('R1', 'ISP', { aIface: 'g0/1', bIface: 'g0/0' });
    net.connect('ISP', 'SRV1', { aIface: 'g0/1', bIface: 'eth0' });

    h1.addRoute(0, 0, ip('192.168.10.1'));
    h2.addRoute(0, 0, ip('192.168.10.1'));
    r1.addRoute(0, 0, ip('203.0.113.2'));
    r1.enableNatOverload('g0/1');
    srv.addRoute(0, 0, ip('198.51.100.1'));

    let s1: number | null = null;
    let s2: number | null = null;
    h1.httpGet(ip('198.51.100.50'), 80, '/', '198.51.100.50', 5_000, (r) => {
      if (r.ok) s1 = r.status;
    });
    h2.httpGet(ip('198.51.100.50'), 80, '/', '198.51.100.50', 5_000, (r) => {
      if (r.ok) s2 = r.status;
    });
    net.scheduler.advanceTo(net.scheduler.now + 8_000);

    expect(s1).toBe(200);
    expect(s2).toBe(200);
    const xlats = r1.getNatTranslations();
    expect(xlats.length).toBeGreaterThanOrEqual(2);
    const ports = new Set(xlats.map((x) => x.trans.srcPort));
    expect(ports.size).toBe(xlats.length);
  });
});
