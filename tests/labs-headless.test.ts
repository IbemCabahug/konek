import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  Host,
  IpDevice,
  Network,
  RouterDevice,
  SwitchDevice,
  createDevice,
  ipToString,
  networkOf,
  parseIp,
  type IcmpEvent,
} from '../src/engine';
import { createCliSession } from '../src/commands';

interface TopoFixture {
  devices: {
    id: string;
    type: 'pc' | 'switch' | 'router';
    ports: { id: string; ipv4: string | null; prefix: number | null; adminUp: boolean }[];
    gateway: string | null;
    routes: { network: string; prefix: number; via: string }[];
  }[];
  links: { id: string; a: { device: string; port: string }; b: { device: string; port: string } }[];
}

interface LabChange {
  op: string;
  device?: string;
  port?: string;
  address?: string | null;
  prefix?: number | null;
  up?: boolean;
  link?: string;
  network?: string;
  via?: string;
}

interface LabCheck {
  check: string;
  device?: string;
  port?: string;
  address?: string;
  prefix?: number;
  source?: string;
  destination?: string;
  success?: boolean;
  network?: string;
  via?: string;
  link?: { id: string; a: { device: string; port: string }; b: { device: string; port: string } };
}

interface LabDef {
  id: string;
  mode: 'learning' | 'troubleshooting';
  base: 'A' | 'B' | 'C';
  initialChanges: LabChange[];
  checks: LabCheck[];
}

const topoFile = JSON.parse(
  readFileSync(resolve(process.cwd(), 'validation/fixtures/topologies.json'), 'utf8'),
) as { topologies: Record<'A' | 'B' | 'C', TopoFixture> };

const labsFile = JSON.parse(
  readFileSync(resolve(process.cwd(), 'validation/fixtures/labs.json'), 'utf8'),
) as { labs: LabDef[] };

const ip = (s: string) => parseIp(s)!;

function buildFromLab(lab: LabDef): Network {
  const base = topoFile.topologies[lab.base];
  const net = new Network();

  for (const d of base.devices) {
    const kind = d.type === 'pc' ? 'host' : d.type;
    const dev = createDevice(net, kind, { id: d.id, name: d.id });
    for (const p of d.ports) {
      const iface = dev.getInterface(p.id)!;
      iface.up = p.adminUp;
      if (p.ipv4 && p.prefix !== null && dev instanceof IpDevice) {
        dev.setIp(p.id, ip(p.ipv4), p.prefix);
      }
    }
  }

  for (const l of base.links) {
    net.connect(l.a.device, l.b.device, { id: l.id, aIface: l.a.port, bIface: l.b.port });
  }

  for (const d of base.devices) {
    const dev = net.devices.get(d.id);
    if (dev instanceof IpDevice) {
      if (d.gateway) expect(dev.addRoute(0, 0, ip(d.gateway))).toBeNull();
      for (const r of d.routes) expect(dev.addRoute(ip(r.network), r.prefix, ip(r.via))).toBeNull();
    }
  }

  for (const ch of lab.initialChanges) {
    if (ch.op === 'setIPv4' && ch.device && ch.port) {
      const dev = net.devices.get(ch.device) as IpDevice;
      dev.setIp(ch.port, ch.address ? ip(ch.address) : null, ch.prefix ?? 24);
    } else if (ch.op === 'disconnect' && ch.link) {
      net.disconnect(ch.link);
    } else if (ch.op === 'setGateway' && ch.device) {
      const dev = net.devices.get(ch.device) as IpDevice;
      dev.delRoute(0, 0);
      if (ch.address) dev.addRoute(0, 0, ip(ch.address));
    } else if (ch.op === 'setAdmin' && ch.device && ch.port && ch.up !== undefined) {
      net.devices.get(ch.device)!.getInterface(ch.port)!.up = ch.up;
    } else if (
      ch.op === 'removeRoute' &&
      ch.device &&
      ch.network &&
      typeof ch.prefix === 'number'
    ) {
      const dev = net.devices.get(ch.device) as IpDevice;
      dev.delRoute(ip(ch.network), ch.prefix);
    }
  }
  return net;
}

function runPingProbe(net: Network, srcId: string, dstId: string): boolean {
  const src = net.devices.get(srcId) as IpDevice;
  const dst = net.devices.get(dstId) as IpDevice;
  const dstIp = dst.interfaces.find((i) => i.ip)?.ip?.addr;
  if (dstIp === undefined) return false;
  const evs: IcmpEvent[] = [];
  const id = src.allocIcmpId();
  src.onIcmp(id, (e) => evs.push(e));
  const err = src.sendEcho(dstIp, id, 1);
  if (err) {
    src.offIcmp(id);
    return false;
  }
  net.scheduler.advanceTo(net.scheduler.now + 10_000);
  src.offIcmp(id);
  return evs.some((e) => e.type === 'reply');
}

function evaluateChecks(net: Network, checks: LabCheck[]): boolean {
  for (const c of checks) {
    if (c.check === 'interfaceIPv4') {
      const iface = net.devices.get(c.device!)?.getInterface(c.port!);
      if (!iface?.ip || ipToString(iface.ip.addr) !== c.address || iface.ip.prefix !== c.prefix) return false;
    } else if (c.check === 'interfaceUp') {
      if (!net.devices.get(c.device!)?.getInterface(c.port!)?.operationalUp) return false;
    } else if (c.check === 'linkPresent' && c.link) {
      const aIface = net.devices.get(c.link.a.device)?.getInterface(c.link.a.port);
      const bIface = net.devices.get(c.link.b.device)?.getInterface(c.link.b.port);
      if (!aIface?.link || aIface.link.other(aIface) !== bIface) return false;
    } else if (c.check === 'gateway') {
      const dev = net.devices.get(c.device!) as IpDevice;
      const def = dev.staticRoutes.find((r) => r.prefix === 0);
      if (!def || def.via === null || ipToString(def.via) !== c.address) return false;
    } else if (c.check === 'routePresent') {
      const dev = net.devices.get(c.device!) as IpDevice;
      const match = dev.staticRoutes.find(
        (r) =>
          r.dest === networkOf(ip(c.network!), c.prefix!) &&
          r.prefix === c.prefix &&
          r.via !== null &&
          ipToString(r.via) === c.via,
      );
      if (!match) return false;
    } else if (c.check === 'ping') {
      const ok = runPingProbe(net, c.source!, c.destination!);
      if (ok !== c.success) return false;
    } else if (c.check === 'coldArpExchange') {
      net.resetDynamicState();
      const beforeTrace = net.traceLog.length;
      const ok = runPingProbe(net, c.source!, c.destination!);
      const arpSeen = net.traceLog
        .slice(beforeTrace)
        .some((t) => t.protocol === 'arp' && (t.action === 'arp-request' || t.action === 'arp-reply'));
      if (!ok || !arpSeen) return false;
    }
  }
  return true;
}

function runCliLines(net: Network, devId: string, lines: string[]): void {
  const cli = createCliSession(net.devices.get(devId)!);
  for (const line of lines) {
    let done = false;
    cli.exec(line, { write: () => {} }, () => {
      done = true;
    });
    net.scheduler.advanceTo(net.scheduler.now + 10_000);
    expect(done).toBe(true);
  }
}

describe('Five MVP Labs L01–L05 headless verification', () => {
  it('L01 (Learning): starts incomplete, passes after cable/IP fixes', () => {
    const lab = labsFile.labs.find((l) => l.id === 'L01')!;
    const net = buildFromLab(lab);
    expect(evaluateChecks(net, lab.checks)).toBe(false);

    const h1 = net.devices.get('H1') as Host;
    const h2 = net.devices.get('H2') as Host;
    const s1 = net.devices.get('S1') as SwitchDevice;
    net.connect(s1.id, h2.id, { id: 'S1:p2-H2:eth0', aIface: 'p2', bIface: 'eth0' });
    h1.setIp('eth0', ip('192.168.10.10'), 24);
    h2.setIp('eth0', ip('192.168.10.20'), 24);
    expect(evaluateChecks(net, lab.checks)).toBe(true);
  });

  it('L02 (Troubleshooting): wrong H2 subnet fails, passes when fixed', () => {
    const lab = labsFile.labs.find((l) => l.id === 'L02')!;
    const net = buildFromLab(lab);
    expect(evaluateChecks(net, lab.checks)).toBe(false);

    (net.devices.get('H2') as Host).setIp('eth0', ip('192.168.10.20'), 24);
    expect(evaluateChecks(net, lab.checks)).toBe(true);
  });

  it('L03 (Learning): router interfaces + gateways configured via CLI', () => {
    const lab = labsFile.labs.find((l) => l.id === 'L03')!;
    const net = buildFromLab(lab);
    expect(evaluateChecks(net, lab.checks)).toBe(false);

    runCliLines(net, 'R1', [
      'enable',
      'configure terminal',
      'interface g0/0',
      'ip address 192.168.10.1 255.255.255.0',
      'no shutdown',
      'exit',
      'interface g0/1',
      'ip address 192.168.20.1 255.255.255.0',
      'no shutdown',
      'end',
    ]);
    (net.devices.get('H1') as Host).addRoute(0, 0, ip('192.168.10.1'));
    (net.devices.get('H2') as Host).addRoute(0, 0, ip('192.168.20.1'));
    expect(evaluateChecks(net, lab.checks)).toBe(true);
  });

  it('L04 (Learning): static routes added on both routers via CLI', () => {
    const lab = labsFile.labs.find((l) => l.id === 'L04')!;
    const net = buildFromLab(lab);
    expect(evaluateChecks(net, lab.checks)).toBe(false);

    runCliLines(net, 'R1', [
      'enable',
      'configure terminal',
      'ip route 192.168.20.0 255.255.255.0 10.0.0.2',
      'end',
    ]);
    runCliLines(net, 'R2', [
      'enable',
      'configure terminal',
      'ip route 192.168.10.0 255.255.255.0 10.0.0.1',
      'end',
    ]);
    expect(evaluateChecks(net, lab.checks)).toBe(true);
  });

  it('L05 (Troubleshooting): disabled R1 g0/1 restored via CLI', () => {
    const lab = labsFile.labs.find((l) => l.id === 'L05')!;
    const net = buildFromLab(lab);
    expect(evaluateChecks(net, lab.checks)).toBe(false);
    expect((net.devices.get('R1') as RouterDevice).getInterface('g0/1')!.up).toBe(false);

    runCliLines(net, 'R1', [
      'enable',
      'configure terminal',
      'interface g0/1',
      'no shutdown',
      'end',
    ]);
    expect(evaluateChecks(net, lab.checks)).toBe(true);
  });
});
