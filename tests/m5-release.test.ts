import { describe, expect, it } from 'vitest';
import {
  Host,
  IpDevice,
  Network,
  RouterDevice,
  SwitchDevice,
  createDevice,
  parseIp,
  serializeNetwork,
  type IcmpEvent,
} from '../src/engine';
import { IosCliSession, createCliSession } from '../src/commands';
import { gradeLab } from '../src/labs';
import { buildStarterCustomLab, exportCustomLabJson, parseCustomLabJson } from '../src/storage';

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

describe('M5 CLI UX & Release Verification', () => {
  it('supports read-only show commands in user EXEC and "do show" in config/config-if modes', () => {
    const net = new Network();
    const r1 = createDevice(net, 'router', { id: 'R1', name: 'R1' }) as RouterDevice;
    const h1 = createDevice(net, 'host', { id: 'H1', name: 'H1' }) as Host;
    net.connect(r1.id, h1.id, { aIface: 'g0/0', bIface: 'eth0' });
    r1.setIp('g0/0', ip('192.168.10.1'), 24);
    r1.enableOspf(true, 0);

    const cli = createCliSession(r1) as IosCliSession;
    expect(cli.getMode()).toBe('user');

    // Read-only show works directly in user EXEC mode
    const userRoute = runCli(cli, net, ['show ip route']);
    expect(userRoute).toContain('C    192.168.10.0/24 is directly connected, g0/0');

    const userOspf = runCli(cli, net, ['show ip ospf neighbor']);
    expect(userOspf).toContain('No OSPF neighbors discovered.');

    // show running-config stays restricted to privileged EXEC mode
    const userRun = runCli(cli, net, ['show running-config']);
    expect(userRun).toContain('requires privileged EXEC mode');

    // do show works inside config and config-if modes
    const cfgOut = runCli(cli, net, [
      'enable',
      'conf t',
      'do show ip route',
      'interface g0/0',
      'do show ip interface brief',
    ]);
    expect(cfgOut).toContain('192.168.10.0/24');
    expect(cfgOut).toContain('g0/0                   192.168.10.1');
    expect(cli.getMode()).toBe('config-if');

    const badDo = runCli(cli, net, ['do reload']);
    expect(badDo).toContain('Usage: do show');
  });

  it('exports, validates, imports, and grades custom Teacher Lab JSON (konek-lab v1)', () => {
    const net = new Network();
    const h1 = createDevice(net, 'host', { id: 'H1', name: 'H1' }) as Host;
    const sw = createDevice(net, 'switch', { id: 'S1', name: 'S1' }) as SwitchDevice;
    const h2 = createDevice(net, 'host', { id: 'H2', name: 'H2' }) as Host;
    net.connect(h1.id, sw.id, { aIface: 'eth0', bIface: 'p1' });
    net.connect(sw.id, h2.id, { aIface: 'p2', bIface: 'eth0' });
    h1.setIp('eth0', ip('10.10.10.11'), 24);
    h2.setIp('eth0', ip('10.10.10.12'), 24);

    const save = serializeNetwork(net, {
      H1: { x: 40, y: 100 },
      S1: { x: 160, y: 100 },
      H2: { x: 280, y: 100 },
    });
    const customFile = buildStarterCustomLab('Classroom Ping Lab', 'learning', save, net);
    const jsonText = exportCustomLabJson(customFile);

    const parsed = parseCustomLabJson(jsonText);
    expect(parsed.lab.isCustom).toBe(true);
    expect(parsed.lab.title).toBe('Classroom Ping Lab');
    expect(parsed.lab.checks.length).toBeGreaterThanOrEqual(3);

    const report = gradeLab(parsed.network, parsed.lab);
    expect(report.allPassed).toBe(true);

    // Negative validation checks
    expect(() => parseCustomLabJson('not-json')).toThrow(/Invalid custom lab JSON/);
    expect(() => parseCustomLabJson('x'.repeat(1_000_005))).toThrow(/1 MB/);

    const badCheck = JSON.parse(jsonText) as Record<string, unknown>;
    badCheck.checks = [{ check: 'unknownEvalCheck', target: 'H1' }];
    expect(() => parseCustomLabJson(JSON.stringify(badCheck))).toThrow(/Invalid lab check/);

    const badSchema = JSON.parse(jsonText) as Record<string, unknown>;
    badSchema.schema = 'wrong';
    expect(() => parseCustomLabJson(JSON.stringify(badSchema))).toThrow(/Unsupported lab schema/);
  });

  it('handles 20-device/30-link target topology and 50-device/100-link stretch topology cleanly', () => {
    // 1. Reference target: 20 devices / 30 links
    // 4 routers in full mesh + cycle (2 extra cross links = 6 router links),
    // 4 switches (1 per router = 4 links), 12 hosts (3 per switch + 8 cross links = 20 links -> total 30 links?
    // Let's construct exact 20 devices and exact 30 links deterministically.)
    const net20 = new Network();
    const routers20: RouterDevice[] = [];
    const switches20: SwitchDevice[] = [];
    const hosts20: Host[] = [];

    for (let i = 1; i <= 4; i++) {
      routers20.push(createDevice(net20, 'router', { id: `R${i}`, name: `R${i}` }) as RouterDevice);
      switches20.push(createDevice(net20, 'switch', { id: `S${i}`, name: `S${i}` }) as SwitchDevice);
    }
    for (let i = 1; i <= 12; i++) {
      hosts20.push(createDevice(net20, 'host', { id: `H${i}`, name: `H${i}` }) as Host);
    }
    expect(net20.devices.size).toBe(20);

    // 4 links: router <-> its switch
    for (let i = 0; i < 4; i++) {
      net20.connect(routers20[i].id, switches20[i].id, { aIface: 'g0/0', bIface: 'p1' });
      routers20[i].setIp('g0/0', ip(`10.${i + 1}.0.1`), 24);
    }
    // 4 links: switch daisy chain (S1-S2, S2-S3, S3-S4, or linear R-to-R ring)
    // Use router chain with 6 point-to-point links (full mesh of 4 routers = 6 links) + no L2 loop!
    // Actually each router only has 4 ports (g0/0..g0/3): g0/0 -> switch, g0/1..g0/3 -> 3 other routers (total 6 mesh links!)
    const meshPairs: [number, string, number, string, string, string][] = [
      [0, 'g0/1', 1, 'g0/1', '172.16.1.1', '172.16.1.2'],
      [1, 'g0/2', 2, 'g0/1', '172.16.2.1', '172.16.2.2'],
      [2, 'g0/2', 3, 'g0/1', '172.16.3.1', '172.16.3.2'],
      [3, 'g0/2', 0, 'g0/2', '172.16.4.1', '172.16.4.2'],
      [0, 'g0/3', 2, 'g0/3', '172.16.5.1', '172.16.5.2'],
      [1, 'g0/3', 3, 'g0/3', '172.16.6.1', '172.16.6.2'],
    ];
    for (const [a, pa, b, pb, ipa, ipb] of meshPairs) {
      net20.connect(routers20[a].id, routers20[b].id, { aIface: pa, bIface: pb });
      routers20[a].setIp(pa, ip(ipa), 30);
      routers20[b].setIp(pb, ip(ipb), 30);
    }
    // 12 links: 3 hosts per switch + dual-NIC/redundant eth links where switches have spare ports -> 12 + 8 = 20 links (Total 4+6+20 = 30)
    for (let i = 0; i < 12; i++) {
      const sw = switches20[i % 4];
      const swPort = `p${Math.floor(i / 4) + 2}`;
      const lan = (i % 4) + 1;
      const hostOctet = Math.floor(i / 4) + 10;
      net20.connect(hosts20[i].id, sw.id, { aIface: 'eth0', bIface: swPort });
      hosts20[i].setIp('eth0', ip(`10.${lan}.0.${hostOctet}`), 24);
      hosts20[i].addRoute(0, 0, ip(`10.${lan}.0.1`));
    }
    // Enable STP on switches so we can add extra switch-to-switch/AP links up to 30 links total safely
    for (const sw of switches20) sw.enableStp(true);
    // Add 10 remaining non-host links across switches (already at 4+6+12 = 22 links, need 8 more = 30 links)
    const extraLinks: [string, string, string, string][] = [
      ['S1', 'p5', 'S2', 'p5'],
      ['S2', 'p6', 'S3', 'p5'],
      ['S3', 'p6', 'S4', 'p5'],
      ['S4', 'p6', 'S1', 'p6'],
      ['S1', 'p7', 'S3', 'p7'],
      ['S2', 'p7', 'S4', 'p7'],
      ['S1', 'p8', 'S4', 'p8'],
      ['S2', 'p8', 'S3', 'p8'],
    ];
    for (const [da, pa, db, pb] of extraLinks) {
      net20.connect(da, db, { aIface: pa, bIface: pb });
    }
    expect(net20.links.size).toBe(30);

    for (const r of routers20) r.enableOspf(true, 0);
    net20.scheduler.advanceTo(net20.scheduler.now + 10_000);

    expect(pingOnce(net20, hosts20[0], ip('10.3.0.10'))).toBe(true);
    expect(net20.traceLog.length).toBeLessThanOrEqual(500);

    const saved20 = serializeNetwork(net20, {});
    const restored20 = parseCustomLabJson(
      exportCustomLabJson(buildStarterCustomLab('Scale 20', 'learning', saved20, net20)),
    );
    expect(restored20.network.devices.size).toBe(20);
    expect(restored20.network.links.size).toBe(30);

    // 2. Stretch target: 50 devices / 100 links (24 switches x 8 ports = 192 endpoints; 26 hosts + 74 switch links = 100 links)
    const net50 = new Network();
    const coreSwitches: SwitchDevice[] = [];
    const accessHosts: Host[] = [];
    for (let i = 1; i <= 24; i++) {
      const sw = createDevice(net50, 'switch', { id: `CS${i}`, name: `CS${i}` }) as SwitchDevice;
      sw.enableStp(true);
      coreSwitches.push(sw);
    }
    for (let i = 1; i <= 26; i++) {
      const h = createDevice(net50, 'host', { id: `CH${i}`, name: `CH${i}` }) as Host;
      h.setIp('eth0', ip(`10.50.0.${i + 10}`), 24);
      accessHosts.push(h);
    }
    expect(net50.devices.size).toBe(50);

    const freePorts = new Map<string, number>();
    for (const sw of coreSwitches) freePorts.set(sw.id, 1);
    const allocPort = (swId: string) => {
      const n = freePorts.get(swId)!;
      freePorts.set(swId, n + 1);
      return `p${n}`;
    };

    for (let i = 0; i < 26; i++) {
      const sw = coreSwitches[i % 24];
      net50.connect(accessHosts[i].id, sw.id, { aIface: 'eth0', bIface: allocPort(sw.id) });
    }
    let swLinks = 0;
    for (let step = 1; step <= 6 && swLinks < 74; step++) {
      for (let i = 0; i < coreSwitches.length && swLinks < 74; i++) {
        const j = (i + step) % coreSwitches.length;
        const paNum = freePorts.get(coreSwitches[i].id)!;
        const pbNum = freePorts.get(coreSwitches[j].id)!;
        if (paNum <= 8 && pbNum <= 8) {
          net50.connect(coreSwitches[i].id, coreSwitches[j].id, {
            aIface: allocPort(coreSwitches[i].id),
            bIface: allocPort(coreSwitches[j].id),
          });
          swLinks++;
        }
      }
    }
    expect(net50.links.size).toBe(100);

    net50.scheduler.advanceTo(net50.scheduler.now + 10_000);
    expect(pingOnce(net50, accessHosts[0], ip('10.50.0.25'))).toBe(true);
    expect(net50.traceLog.length).toBeLessThanOrEqual(500);
  });
});
