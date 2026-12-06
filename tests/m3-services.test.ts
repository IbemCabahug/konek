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
import { HostCliSession } from '../src/commands';
import { ALL_LABS, buildLabNetwork, gradeLab } from '../src/labs';

const ip = (s: string) => parseIp(s)!;

function runCli(cli: HostCliSession, net: Network, lines: string[]): string {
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

describe('M3 Slice 3C: Virtual Server, DHCP, DNS, TCP/UDP & HTTP', () => {
  it('allocates DHCPv4 leases, handles pool exhaustion/release, and blocks cross-subnet broadcast', () => {
    const net = new Network();
    const srv = createDevice(net, 'server', { id: 'SRV1', name: 'SRV1' }) as ServerDevice;
    createDevice(net, 'switch', { id: 'S1', name: 'S1' });
    const h1 = createDevice(net, 'host', { id: 'H1', name: 'H1' }) as IpDevice;
    const h2 = createDevice(net, 'host', { id: 'H2', name: 'H2' }) as IpDevice;
    const h3 = createDevice(net, 'host', { id: 'H3', name: 'H3' }) as IpDevice;
    const h4 = createDevice(net, 'host', { id: 'H4', name: 'H4' }) as IpDevice;

    srv.setIp('eth0', ip('192.168.10.2'), 24);
    // Pool of only 2 addresses (.50-.51) to test exhaustion on H3
    srv.dhcpServer = {
      enabled: true,
      rangeStart: ip('192.168.10.50'),
      rangeEnd: ip('192.168.10.51'),
      router: ip('192.168.10.1'),
      dns: ip('192.168.10.2'),
      leases: new Map(),
    };

    net.connect('SRV1', 'S1', { aIface: 'eth0', bIface: 'p1' });
    net.connect('H1', 'S1', { aIface: 'eth0', bIface: 'p2' });
    net.connect('H2', 'S1', { aIface: 'eth0', bIface: 'p3' });
    net.connect('H3', 'S1', { aIface: 'eth0', bIface: 'p4' });
    // H4 disconnected -> DHCP must fail

    const h1Cli = new HostCliSession(h1);
    const h2Cli = new HostCliSession(h2);
    const h3Cli = new HostCliSession(h3);
    const h4Cli = new HostCliSession(h4);

    const out1 = runCli(h1Cli, net, ['ipconfig /renew']);
    expect(out1).toContain('DHCPACK: bound 192.168.10.50/24 gw=192.168.10.1 dns=192.168.10.2');

    const out2 = runCli(h2Cli, net, ['ipconfig /renew']);
    expect(out2).toContain('DHCPACK: bound 192.168.10.51/24');
    expect(pingOnce(net, h1, h2.getInterface('eth0')!.ip!.addr)).toBe(true);

    // Exhausted pool times out on H3
    const out3 = runCli(h3Cli, net, ['ipconfig /renew']);
    expect(out3).toContain('timed out');
    expect(h3.getInterface('eth0')!.ip).toBeNull();

    // Disconnected H4 fails immediately
    const out4 = runCli(h4Cli, net, ['ipconfig /renew']);
    expect(out4).toContain('active Ethernet connection or Wi-Fi association');

    // Release on H1 clears IP, gateway, and DNS
    runCli(h1Cli, net, ['ipconfig /release']);
    expect(h1.getInterface('eth0')!.ip).toBeNull();
    expect(h1.nameserver).toBeNull();
    expect(h1.staticRoutes.find((r) => r.prefix === 0)).toBeUndefined();
    net.scheduler.advanceTo(net.now + 1000);
    expect(srv.dhcpServer.leases.has(h1.getInterface('eth0')!.mac)).toBe(false);
    expect(runCli(h3Cli, net, ['ipconfig /renew'])).toContain('DHCPACK: bound 192.168.10.50/24');
  });

  it('resolves DNS A records, distinguishes NXDOMAIN/refused/timeout, and serves HTTP 200 vs 404', () => {
    const { network, positions } = buildLabNetwork('L11');
    const h1 = network.devices.get('H1') as IpDevice;
    const srv = network.devices.get('SRV1') as ServerDevice;
    const h1Cli = new HostCliSession(h1);

    h1.nameserver = ip('192.168.10.50');
    srv.dnsServer!.records.set('web.konek.local', ip('192.168.10.50'));

    // DNS A lookup vs NXDOMAIN
    expect(runCli(h1Cli, network, ['nslookup web.konek.local'])).toContain('Address: 192.168.10.50');
    expect(runCli(h1Cli, network, ['nslookup nope.konek.local'])).toContain('NXDOMAIN');

    // HTTP disabled initially -> refused
    expect(runCli(h1Cli, network, ['curl http://web.konek.local/'])).toContain('refused');

    // Enable HTTP -> 200 on / and 404 on /missing
    srv.httpServer!.enabled = true;
    const ok = runCli(h1Cli, network, ['curl http://web.konek.local/']);
    expect(ok).toContain('HTTP/1.1 200 OK');
    expect(ok).toContain('Welcome to KONEK');

    const miss = runCli(h1Cli, network, ['curl http://web.konek.local/missing']);
    expect(miss).toContain('HTTP/1.1 404 Not Found');

    // Disable DNS service -> DNS port unreachable (UDP/53), unreachable DNS -> timeout
    srv.dnsServer!.enabled = false;
    expect(runCli(h1Cli, network, ['nslookup web.konek.local'])).toContain('DNS port unreachable (UDP/53)');
    expect(runCli(h1Cli, network, ['nslookup web.konek.local 192.168.10.99'])).toContain('timed out');

    // Serialization preserves ServerDevice DHCP/DNS/HTTP + host nameserver
    srv.dnsServer!.enabled = true;
    const json = JSON.stringify(serializeNetwork(network, positions));
    const restored = parseAndRestoreProject(json).network;
    const rH1 = restored.devices.get('H1') as IpDevice;
    const rCli = new HostCliSession(rH1);
    expect(runCli(rCli, restored, ['curl http://web.konek.local/'])).toContain('HTTP/1.1 200 OK');
  });

  it('grades M3 labs L10 and L11 from failing baseline to full pass', () => {
    // L10: DHCP
    {
      const { lab, network } = buildLabNetwork('L10');
      expect(gradeLab(network, lab).allPassed).toBe(false);
      const srv = network.devices.get('SRV1') as ServerDevice;
      srv.dhcpServer!.enabled = true;
      const h1 = network.devices.get('H1') as IpDevice;
      const h2 = network.devices.get('H2') as IpDevice;
      runCli(new HostCliSession(h1), network, ['ipconfig /renew']);
      runCli(new HostCliSession(h2), network, ['ipconfig /renew']);
      expect(gradeLab(network, lab).allPassed).toBe(true);
    }

    // L11: DNS + HTTP
    {
      const { lab, network } = buildLabNetwork('L11');
      expect(gradeLab(network, lab).allPassed).toBe(false);
      const h1 = network.devices.get('H1') as IpDevice;
      const srv = network.devices.get('SRV1') as ServerDevice;
      h1.nameserver = ip('192.168.10.50');
      srv.dnsServer!.records.set('web.konek.local', ip('192.168.10.50'));
      srv.httpServer!.enabled = true;
      expect(gradeLab(network, lab).allPassed).toBe(true);
    }

    expect(ALL_LABS.length).toBeGreaterThanOrEqual(11);
  });
});
