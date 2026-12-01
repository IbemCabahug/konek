import { describe, expect, it } from 'vitest';
import {
  IpDevice,
  Network,
  ipv6NetworkOf,
  ipv6ToString,
  parseAndRestoreProject,
  parseIpv6,
  parseIpv6Cidr,
  serializeNetwork,
  type Icmpv6Event,
} from '../src/engine';
import { HostCliSession, IosCliSession } from '../src/commands';
import { buildLabNetwork, gradeLab } from '../src/labs';

function runCli(cli: HostCliSession | IosCliSession, net: Network, lines: string[]): string {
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

function ping6Once(net: Network, src: IpDevice, dstStr: string): boolean {
  const dst = parseIpv6(dstStr)!;
  const evs: Icmpv6Event[] = [];
  const id = src.allocIcmpId();
  src.onIcmp6(id, (e) => evs.push(e));
  const err = src.sendEcho6(dst, id, 1);
  if (err) {
    src.offIcmp6(id);
    return false;
  }
  net.scheduler.advanceTo(net.scheduler.now + 8_000);
  src.offIcmp6(id);
  return evs.some((e) => e.type === 'reply');
}

describe('M4 Slice 4D: Dual-Stack IPv6, NDP & ICMPv6', () => {
  it('parses, compresses, and computes IPv6 prefixes accurately', () => {
    const a = parseIpv6('2001:0db8:0000:0000:0000:0000:0000:0010');
    expect(a).not.toBeNull();
    expect(ipv6ToString(a!)).toBe('2001:db8::10');

    const cidr = parseIpv6Cidr('2001:DB8:1:0::55/64');
    expect(cidr).not.toBeNull();
    expect(ipv6ToString(ipv6NetworkOf(cidr!.addr, cidr!.prefix))).toBe('2001:db8:1::');

    expect(parseIpv6('2001:::1')).toBeNull();
    expect(parseIpv6('2001:db8::1::2')).toBeNull();
    expect(parseIpv6Cidr('2001:db8::1/129')).toBeNull();
  });

  it('requires ipv6 unicast-routing on R1, runs NDP + ICMPv6 ping/tracert, and grades L17', () => {
    const { lab, network } = buildLabNetwork('L17');
    const r1 = network.devices.get('R1') as IpDevice;
    const h1 = network.devices.get('H1') as IpDevice;
    const h2 = network.devices.get('H2') as IpDevice;

    expect(gradeLab(network, lab).allPassed).toBe(false);

    // Enable unicast routing on R1 via CLI and configure H2 IPv6
    const r1Cli = new IosCliSession(r1);
    runCli(r1Cli, network, ['enable', 'conf t', 'ipv6 unicast-routing', 'end']);

    // H2 still unconfigured -> ping6 fails
    h2.setIpv6('eth0', parseIpv6('2001:db8:2::20')!, 64);
    h2.addIpv6Route(0n, 0, parseIpv6('2001:db8:2::1')!);

    expect(ping6Once(network, h1, '2001:db8:2::20')).toBe(true);
    expect(network.traceLog.some((e) => e.protocol === 'ndp' && e.action === 'ndp-ns')).toBe(true);
    expect(network.traceLog.some((e) => e.protocol === 'ndp' && e.action === 'ndp-na')).toBe(true);

    const h1Cli = new HostCliSession(h1);
    const cliOut = runCli(h1Cli, network, ['ping -c 2 2001:db8:2::20', 'tracert 2001:db8:2::20', 'ndp -a']);
    expect(cliOut).toContain('2 received, 0% packet loss');
    expect(cliOut).toContain('2001:db8:1::1');
    expect(cliOut).toContain('2001:db8:2::20');

    const rShow = runCli(r1Cli, network, ['show ipv6 route', 'show ipv6 neighbors']);
    expect(rShow).toContain('2001:db8:1::/64');
    expect(rShow).toContain('2001:db8:2::/64');

    expect(gradeLab(network, lab).allPassed).toBe(true);

    // Save/restore round-trip preserves IPv6 config and routing
    const raw = JSON.stringify(serializeNetwork(network));
    const restored = parseAndRestoreProject(raw);
    expect(gradeLab(restored.network, lab).allPassed).toBe(true);
  });
});
