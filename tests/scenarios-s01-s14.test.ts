import { describe, expect, it } from 'vitest';
import {
  Host,
  Network,
  RouterDevice,
  SwitchDevice,
  createDevice,
  ipToString,
  parseCidr,
  parseIp,
  parseAndRestoreProject,
  serializeNetwork,
  type EthernetFrame,
  type IcmpEvent,
  type IpDevice,
  type NetInterface,
  type WireTransfer,
} from '../src/engine';
import { createCliSession } from '../src/commands';

const ip = (s: string) => parseIp(s)!;

function setCidr(dev: IpDevice, ifname: string, cidr: string): void {
  const c = parseCidr(cidr)!;
  expect(dev.setIp(ifname, c.addr, c.prefix)).toBeNull();
}

function collectIcmp(dev: IpDevice, id: number): IcmpEvent[] {
  const evs: IcmpEvent[] = [];
  dev.onIcmp(id, (e) => evs.push(e));
  return evs;
}

function execCli(net: Network, dev: IpDevice | SwitchDevice, line: string, advance = 10_000): string {
  const sess = createCliSession(dev);
  const out: string[] = [];
  let done = false;
  sess.exec(line, { write: (s) => out.push(s) }, () => {
    done = true;
  });
  net.scheduler.advanceTo(net.scheduler.now + advance);
  expect(done).toBe(true);
  return out.join('');
}

function buildTopoA() {
  const net = new Network();
  const h1 = createDevice(net, 'host', { id: 'H1', name: 'H1' }) as Host;
  const s1 = createDevice(net, 'switch', { id: 'S1', name: 'S1' }) as SwitchDevice;
  const h2 = createDevice(net, 'host', { id: 'H2', name: 'H2' }) as Host;
  const l1 = net.connect(h1.id, s1.id, { id: 'H1:eth0-S1:p1', aIface: 'eth0', bIface: 'p1' });
  const l2 = net.connect(s1.id, h2.id, { id: 'S1:p2-H2:eth0', aIface: 'p2', bIface: 'eth0' });
  setCidr(h1, 'eth0', '192.168.10.10/24');
  setCidr(h2, 'eth0', '192.168.10.20/24');
  return { net, h1, s1, h2, l1, l2 };
}

function buildTopoB() {
  const net = new Network();
  const h1 = createDevice(net, 'host', { id: 'H1', name: 'H1' }) as Host;
  const s1 = createDevice(net, 'switch', { id: 'S1', name: 'S1' }) as SwitchDevice;
  const r1 = createDevice(net, 'router', { id: 'R1', name: 'R1' }) as RouterDevice;
  const s2 = createDevice(net, 'switch', { id: 'S2', name: 'S2' }) as SwitchDevice;
  const h2 = createDevice(net, 'host', { id: 'H2', name: 'H2' }) as Host;
  net.connect(h1.id, s1.id, { aIface: 'eth0', bIface: 'p1' });
  net.connect(s1.id, r1.id, { aIface: 'p2', bIface: 'g0/0' });
  net.connect(r1.id, s2.id, { aIface: 'g0/1', bIface: 'p1' });
  net.connect(s2.id, h2.id, { aIface: 'p2', bIface: 'eth0' });
  setCidr(h1, 'eth0', '192.168.10.10/24');
  setCidr(r1, 'g0/0', '192.168.10.1/24');
  setCidr(r1, 'g0/1', '192.168.20.1/24');
  setCidr(h2, 'eth0', '192.168.20.20/24');
  expect(h1.addRoute(0, 0, ip('192.168.10.1'))).toBeNull();
  expect(h2.addRoute(0, 0, ip('192.168.20.1'))).toBeNull();
  return { net, h1, s1, r1, s2, h2 };
}

function buildTopoC() {
  const net = new Network();
  const h1 = createDevice(net, 'host', { id: 'H1', name: 'H1' }) as Host;
  const s1 = createDevice(net, 'switch', { id: 'S1', name: 'S1' }) as SwitchDevice;
  const r1 = createDevice(net, 'router', { id: 'R1', name: 'R1' }) as RouterDevice;
  const r2 = createDevice(net, 'router', { id: 'R2', name: 'R2' }) as RouterDevice;
  const s2 = createDevice(net, 'switch', { id: 'S2', name: 'S2' }) as SwitchDevice;
  const h2 = createDevice(net, 'host', { id: 'H2', name: 'H2' }) as Host;
  net.connect(h1.id, s1.id, { aIface: 'eth0', bIface: 'p1' });
  net.connect(s1.id, r1.id, { aIface: 'p2', bIface: 'g0/0' });
  net.connect(r1.id, r2.id, { aIface: 'g0/1', bIface: 'g0/0' });
  net.connect(r2.id, s2.id, { aIface: 'g0/1', bIface: 'p1' });
  net.connect(s2.id, h2.id, { aIface: 'p2', bIface: 'eth0' });
  setCidr(h1, 'eth0', '192.168.10.10/24');
  setCidr(r1, 'g0/0', '192.168.10.1/24');
  setCidr(r1, 'g0/1', '10.0.0.1/30');
  setCidr(r2, 'g0/0', '10.0.0.2/30');
  setCidr(r2, 'g0/1', '192.168.20.1/24');
  setCidr(h2, 'eth0', '192.168.20.20/24');
  expect(h1.addRoute(0, 0, ip('192.168.10.1'))).toBeNull();
  expect(h2.addRoute(0, 0, ip('192.168.20.1'))).toBeNull();
  expect(r1.addRoute(ip('192.168.20.0'), 24, ip('10.0.0.2'))).toBeNull();
  expect(r2.addRoute(ip('192.168.10.0'), 24, ip('10.0.0.1'))).toBeNull();
  return { net, h1, s1, r1, r2, s2, h2 };
}

describe('KONEK M1 Acceptance Scenarios S01–S14', () => {
  it('S01: cold ARP + echo + MAC learning + trace correlation', () => {
    const { net, h1, s1, h2 } = buildTopoA();
    const wires: WireTransfer[] = [];
    net.onWireTransfer = (t) => wires.push(t);

    const evs = collectIcmp(h1, 1);
    expect(h1.sendEcho(ip('192.168.10.20'), 1, 1)).toBeNull();
    net.scheduler.advanceTo(10_000);

    expect(evs).toEqual([{ type: 'reply', from: ip('192.168.10.20'), seq: 1, ttl: 64 }]);
    expect(s1.macTable.get(`1|${h1.getInterface('eth0')!.mac}`)?.iface.name).toBe('p1');
    expect(s1.macTable.get(`1|${h2.getInterface('eth0')!.mac}`)?.iface.name).toBe('p2');
    expect(wires.some((w) => w.kind === 'arp')).toBe(true);
    expect(net.traceLog.some((t) => t.correlationId === 'icmp:1:1' && t.action === 'deliver-echo-reply')).toBe(true);
  });

  it('S02: warm ARP avoids redundant ARP and re-resolves after ARP cache expiry', () => {
    const { net, h1 } = buildTopoA();
    const evs1 = collectIcmp(h1, 1);
    h1.sendEcho(ip('192.168.10.20'), 1, 1);
    net.scheduler.advanceTo(10_000);
    expect(evs1[0]?.type).toBe('reply');

    const wiresWarm: WireTransfer[] = [];
    net.onWireTransfer = (t) => wiresWarm.push(t);
    const evs2 = collectIcmp(h1, 2);
    h1.sendEcho(ip('192.168.10.20'), 2, 1);
    net.scheduler.advanceTo(20_000);
    expect(evs2[0]?.type).toBe('reply');
    expect(wiresWarm.some((w) => w.kind === 'arp')).toBe(false);

    // Advance past arpTimeoutMs (60s) and verify fresh ARP resolution occurs.
    net.scheduler.advanceTo(90_000);
    const wiresExpired: WireTransfer[] = [];
    net.onWireTransfer = (t) => wiresExpired.push(t);
    const evs3 = collectIcmp(h1, 3);
    h1.sendEcho(ip('192.168.10.20'), 3, 1);
    net.scheduler.advanceTo(100_000);
    expect(evs3[0]?.type).toBe('reply');
    expect(wiresExpired.some((w) => w.kind === 'arp')).toBe(true);
  });

  it('S03: wrong subnet without gateway fails locally with zero off-link ARP', () => {
    const { net, h1, h2 } = buildTopoA();
    setCidr(h2, 'eth0', '192.168.20.20/24');
    const wires: WireTransfer[] = [];
    net.onWireTransfer = (t) => wires.push(t);

    const err = h1.sendEcho(ip('192.168.20.20'), 1, 1);
    net.scheduler.advanceTo(10_000);
    expect(err).toBe('Network is unreachable');
    expect(wires).toHaveLength(0);
    expect(net.traceLog.some((t) => t.action === 'route-miss')).toBe(true);
  });

  it('S04: disconnected cable fails; reconnecting restores echo', () => {
    const { net, h1, s1, h2, l2 } = buildTopoA();
    net.disconnect(l2.id);

    const evs1 = collectIcmp(h1, 1);
    expect(h1.sendEcho(ip('192.168.10.20'), 1, 1)).toBeNull();
    net.scheduler.advanceTo(10_000);
    expect(evs1.some((e) => e.type === 'reply')).toBe(false);
    expect(evs1[0]).toMatchObject({ type: 'send-error', message: 'Destination Host Unreachable' });

    net.connect(s1.id, h2.id, { aIface: 'p2', bIface: 'eth0' });
    const evs2 = collectIcmp(h1, 2);
    expect(h1.sendEcho(ip('192.168.10.20'), 2, 1)).toBeNull();
    net.scheduler.advanceTo(20_000);
    expect(evs2[0]?.type).toBe('reply');
  });

  it('S05: two LANs via R1 — gateway ARP, L2 MAC rewrite, L3 preserved, TTL decremented', () => {
    const { net, h1, r1, h2 } = buildTopoB();
    const seen: { at: string; frame: EthernetFrame }[] = [];
    const origR1 = r1.receiveFrame.bind(r1);
    r1.receiveFrame = (iface: NetInterface, frame: EthernetFrame) => {
      seen.push({ at: `R1:${iface.name}`, frame });
      origR1(iface, frame);
    };
    const origH2 = h2.receiveFrame.bind(h2);
    h2.receiveFrame = (iface: NetInterface, frame: EthernetFrame) => {
      seen.push({ at: 'H2:eth0', frame });
      origH2(iface, frame);
    };

    const evs = collectIcmp(h1, 1);
    expect(h1.sendEcho(ip('192.168.20.20'), 1, 1)).toBeNull();
    net.scheduler.advanceTo(20_000);

    expect(evs[0]).toMatchObject({ type: 'reply', from: ip('192.168.20.20'), ttl: 63 });
    expect(h1.arpTable.has(ip('192.168.10.1'))).toBe(true);
    expect(h1.arpTable.has(ip('192.168.20.20'))).toBe(false);

    const atR1 = seen.find(
      (x) => x.at === 'R1:g0/0' && x.frame.payload.kind === 'ipv4' &&
        'l4' in x.frame.payload && x.frame.payload.l4.kind === 'icmp',
    )!;
    const atH2 = seen.find(
      (x) => x.at === 'H2:eth0' && x.frame.payload.kind === 'ipv4' &&
        'l4' in x.frame.payload && x.frame.payload.l4.kind === 'icmp',
    )!;
    expect(atR1.frame.srcMac).toBe(h1.getInterface('eth0')!.mac);
    expect(atR1.frame.dstMac).toBe(r1.getInterface('g0/0')!.mac);
    expect(atH2.frame.srcMac).toBe(r1.getInterface('g0/1')!.mac);
    expect(atH2.frame.dstMac).toBe(h2.getInterface('eth0')!.mac);
    if (atR1.frame.payload.kind === 'ipv4' && atH2.frame.payload.kind === 'ipv4') {
      expect(atR1.frame.payload.ttl).toBe(64);
      expect(atH2.frame.payload.ttl).toBe(63);
      expect(atH2.frame.payload.src).toBe(ip('192.168.10.10'));
      expect(atH2.frame.payload.dst).toBe(ip('192.168.20.20'));
    }
  });

  it('S06: missing return route on R2 fails echo; restoring route succeeds', () => {
    const { net, h1, r2 } = buildTopoC();
    expect(r2.delRoute(ip('192.168.10.0'), 24)).toBeNull();

    const evs1 = collectIcmp(h1, 1);
    expect(h1.sendEcho(ip('192.168.20.20'), 1, 1)).toBeNull();
    net.scheduler.advanceTo(20_000);
    expect(evs1.some((e) => e.type === 'reply')).toBe(false);

    expect(r2.addRoute(ip('192.168.10.0'), 24, ip('10.0.0.1'))).toBeNull();
    const evs2 = collectIcmp(h1, 2);
    expect(h1.sendEcho(ip('192.168.20.20'), 2, 1)).toBeNull();
    net.scheduler.advanceTo(40_000);
    expect(evs2[0]).toMatchObject({ type: 'reply', from: ip('192.168.20.20'), ttl: 62 });
  });

  it('S07: switch floods broadcast, isolates learned unicast from H3, and ages MAC entries', () => {
    const { net, h1, s1 } = buildTopoA();
    const h3 = createDevice(net, 'host', { id: 'H3', name: 'H3' }) as Host;
    net.connect(s1.id, h3.id, { aIface: 'p3', bIface: 'eth0' });
    setCidr(h3, 'eth0', '192.168.10.30/24');

    const h3Frames: EthernetFrame[] = [];
    const origH3 = h3.receiveFrame.bind(h3);
    h3.receiveFrame = (iface: NetInterface, frame: EthernetFrame) => {
      h3Frames.push(frame);
      origH3(iface, frame);
    };

    const evs = collectIcmp(h1, 1);
    h1.sendEcho(ip('192.168.10.20'), 1, 1);
    net.scheduler.advanceTo(10_000);
    expect(evs[0]?.type).toBe('reply');

    expect(h3Frames.some((f) => f.payload.kind === 'arp' && f.payload.op === 'request')).toBe(true);
    expect(h3Frames.some((f) => f.payload.kind === 'ipv4')).toBe(false);
    expect(s1.getMacEntries()).toHaveLength(2);

    // Advance past macAgingMs (300s) and verify switch MAC table ages out.
    net.scheduler.advanceTo(320_000);
    expect(s1.getMacEntries()).toHaveLength(0);
  });

  it('S08: admin down on R1 g0/1 withdraws route and blocks ping; up restores', () => {
    const { net, h1, r1 } = buildTopoB();
    r1.getInterface('g0/1')!.up = false;

    expect(r1.lookupRoute(ip('192.168.20.20'))).toBeNull();
    const evs1 = collectIcmp(h1, 1);
    h1.sendEcho(ip('192.168.20.20'), 1, 1);
    net.scheduler.advanceTo(20_000);
    expect(evs1[0]).toMatchObject({ type: 'unreachable', code: 'net', from: ip('192.168.10.1') });

    r1.getInterface('g0/1')!.up = true;
    const evs2 = collectIcmp(h1, 2);
    h1.sendEcho(ip('192.168.20.20'), 2, 1);
    net.scheduler.advanceTo(40_000);
    expect(evs2[0]?.type).toBe('reply');
  });

  it('S09: longest prefix match selects /24 over /16 over default', () => {
    const net = new Network();
    const r = createDevice(net, 'router') as RouterDevice;
    const sw = createDevice(net, 'switch') as SwitchDevice;
    net.connect(r.id, sw.id, { aIface: 'g0/0', bIface: 'p1' });
    setCidr(r, 'g0/0', '10.0.0.254/24');
    expect(r.addRoute(ip('0.0.0.0'), 0, ip('10.0.0.1'))).toBeNull();
    expect(r.addRoute(ip('172.16.0.0'), 16, ip('10.0.0.2'))).toBeNull();
    expect(r.addRoute(ip('172.16.5.0'), 24, ip('10.0.0.3'))).toBeNull();

    expect(ipToString(r.lookupRoute(ip('172.16.5.10'))!.via!)).toBe('10.0.0.3');
    expect(ipToString(r.lookupRoute(ip('172.16.9.1'))!.via!)).toBe('10.0.0.2');
    expect(ipToString(r.lookupRoute(ip('203.0.113.1'))!.via!)).toBe('10.0.0.1');
  });

  it('S10: TTL=1 expires at R1 and returns ICMP time-exceeded without echo reply', () => {
    const { net, h1 } = buildTopoB();
    const evs = collectIcmp(h1, 1);
    expect(h1.sendEcho(ip('192.168.20.20'), 1, 1, 1)).toBeNull();
    net.scheduler.advanceTo(20_000);
    expect(evs).toEqual([{ type: 'time-exceeded', from: ip('192.168.10.1'), seq: 1 }]);
  });

  it('S11: invalid IPv4, noncontiguous mask, and wrong CLI mode fail atomically', () => {
    const { net, r1 } = buildTopoB();
    const beforeIp = r1.getInterface('g0/0')!.ip;
    const beforeRoutes = [...r1.staticRoutes];

    const cli = createCliSession(r1);
    const out: string[] = [];
    const run = (line: string) => {
      let ok = false;
      cli.exec(line, { write: (s) => out.push(s) }, () => {
        ok = true;
      });
      expect(ok).toBe(true);
    };

    // Wrong mode command in user EXEC
    run('configure terminal');
    expect(cli.getMode()).toBe('user');
    run('enable');
    run('configure terminal');
    run('interface g0/0');
    run('ip address 256.1.1.1 255.255.255.0');
    run('ip address 192.168.10.5 255.0.255.0');
    expect(r1.getInterface('g0/0')!.ip).toEqual(beforeIp);
    expect(r1.staticRoutes).toEqual(beforeRoutes);
    expect(execCli(net, r1, 'ip address 192.168.10.5 255.255.255.0')).toContain('Invalid command');
  });

  it('S12: two-switch L2 cycle is rejected explicitly without mutating links', () => {
    const net = new Network();
    const s1 = createDevice(net, 'switch', { id: 'S1', name: 'S1' }) as SwitchDevice;
    const s2 = createDevice(net, 'switch', { id: 'S2', name: 'S2' }) as SwitchDevice;
    const s3 = createDevice(net, 'switch', { id: 'S3', name: 'S3' }) as SwitchDevice;
    net.connect(s1.id, s2.id, { aIface: 'p1', bIface: 'p1' });
    net.connect(s2.id, s3.id, { aIface: 'p2', bIface: 'p1' });
    const linksBefore = net.links.size;

    expect(() => net.connect(s3.id, s1.id, { aIface: 'p2', bIface: 'p2' })).toThrow(/L2 loop rejected/i);
    expect(net.links.size).toBe(linksBefore);
  });

  it('S13: deterministic trace ordering, frozen pause clock, and stepNext granularity', () => {
    const runTrace = () => {
      const { net, h1 } = buildTopoA();
      expect(net.scheduler.now).toBe(0);
      h1.sendEcho(ip('192.168.10.20'), 1, 1);
      expect(net.scheduler.now).toBe(0); // paused until stepped
      expect(net.scheduler.stepNext()).toBe(true);
      expect(net.scheduler.now).toBe(80);
      net.scheduler.advanceTo(10_000);
      return net.traceLog.map((e) => `${e.t}:${e.deviceId}:${e.protocol}:${e.action}`);
    };
    expect(runTrace()).toEqual(runTrace());
  });

  it('S14: save/restore Topology B preserves positions/config/ping; bad JSON does not corrupt live project', () => {
    const { net } = buildTopoB();
    const positions = {
      H1: { x: 30, y: 230 },
      S1: { x: 30, y: 140 },
      R1: { x: 160, y: 50 },
      S2: { x: 290, y: 140 },
      H2: { x: 290, y: 230 },
    };
    const json = JSON.stringify(serializeNetwork(net, positions));
    const restored = parseAndRestoreProject(json);

    expect(restored.positions.R1).toEqual({ x: 160, y: 50 });
    const h1b = restored.network.devices.get('H1') as Host;
    const evs = collectIcmp(h1b, 1);
    expect(h1b.sendEcho(ip('192.168.20.20'), 1, 1)).toBeNull();
    restored.network.scheduler.advanceTo(20_000);
    expect(evs[0]?.type).toBe('reply');

    expect(() => parseAndRestoreProject('{invalid json')).toThrow();
    expect(() => parseAndRestoreProject(JSON.stringify({ app: 'other', schemaVersion: 1 }))).toThrow();
    expect(() => parseAndRestoreProject('x'.repeat(1_048_577))).toThrow();
    // Existing network remains intact
    expect(net.devices.size).toBe(5);
  });
});
