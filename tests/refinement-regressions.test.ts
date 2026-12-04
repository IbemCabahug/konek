import { describe, expect, it, vi } from 'vitest';
import { IpDevice, Network, SwitchDevice, createDevice, parseCidr, parseIp, parseIpv6, parseIpv6Cidr } from '../src/engine';
import { buildLabNetwork, gradeLab } from '../src/labs';
import { resolvePortPairAction, selectDefaultPortPair } from '../src/app/portPicker';

describe('refinement regressions', () => {
  it('accepts decimal prefixes and rejects malformed IPv4 and IPv6 prefixes', () => {
    expect(parseCidr('192.0.2.1/32')?.prefix).toBe(32);
    expect(parseCidr('192.0.2.256/24')).toBeNull();
    expect(parseCidr('192.0.2.1/0x18')).toBeNull();
    for (const prefix of [0, 64, 128]) {
      expect(parseIpv6Cidr(`2001:db8::/${prefix}`)?.prefix).toBe(prefix);
    }
    for (const prefix of ['', '   ', '0x40', '-1', '129', '64.5', '64.0', '+64', '6e1']) {
      expect(parseIpv6Cidr(`2001:db8::/${prefix}`), prefix).toBeNull();
    }
    expect(parseIpv6Cidr('::ffff:192.0.2.1/128')?.addr).toBe(parseIpv6('::ffff:c000:201'));
    expect(parseIpv6('192.0.2.1::')).toBeNull();
    const pc = createDevice(new Network(), 'host') as IpDevice;
    expect(pc.setIpv6('eth0', parseIpv6('::ffff:c000:201')!, 128)).toMatch(/unicast IPv6 address/);
    expect(pc.getInterface('eth0')?.ipv6).toBeNull();
  });

  it('sends OSPF directly over link-local IPv4 multicast without UDP ports', () => {
    const { network } = buildLabNetwork('L14');
    const frames = vi.spyOn(network, 'emitWire');
    const r1 = network.devices.get('R1') as IpDevice;
    r1.enableOspf(true, 0);
    network.scheduler.advanceTo(6000);
    expect(frames.mock.calls[0][3]).toMatchObject({
      dstMac: '01:00:5e:00:00:05',
      payload: {
        kind: 'ipv4', protocol: 89, ttl: 1, dst: parseIp('224.0.0.5'),
        ospf: { kind: 'ospf-hello' },
      },
    });
    expect(r1.udpListening(89)).toBe(false);
    expect(r1.lookupRoute(parseIp('192.168.20.20')!)?.kind).toBe('ospf');
  });

  it('uses solicited-node multicast for IPv6 and a unicast advertisement', () => {
    const net = new Network();
    const a = createDevice(net, 'host') as IpDevice;
    const b = createDevice(net, 'host') as IpDevice;
    const source = parseIpv6('2001:db8::1')!;
    const target = parseIpv6('2001:db8::ab:cdef')!;
    a.setIpv6('eth0', source, 64);
    b.setIpv6('eth0', target, 64);
    net.connect(a.id, b.id);
    const frames = vi.spyOn(net, 'emitWire');
    a.sendEcho6(target, a.allocIcmpId(), 1);
    net.scheduler.advanceTo(1000);
    const payloads = frames.mock.calls.map((call) => call[3]);
    expect(payloads[0]).toMatchObject({
      dstMac: '33:33:ff:ab:cd:ef', payload: {
        kind: 'ipv6', src: source, dst: parseIpv6('ff02::1:ffab:cdef'), hopLimit: 255,
        icmpv6: { type: 'ndp-ns', target },
      },
    });
    expect(payloads[1]).toMatchObject({
      dstMac: a.getInterface('eth0')!.mac, payload: {
        kind: 'ipv6', src: target, dst: source, hopLimit: 255, icmpv6: { type: 'ndp-na' },
      },
    });
    expect(a.ndpTable.get(target)?.mac).toBe(b.getInterface('eth0')!.mac);
  });

  it('ignores Neighbor Solicitations that could have crossed a router', () => {
    const net = new Network();
    const a = createDevice(net, 'host') as IpDevice;
    const b = createDevice(net, 'host') as IpDevice;
    const src = parseIpv6('2001:db8::1')!;
    const target = parseIpv6('2001:db8::2')!;
    b.setIpv6('eth0', target, 64);
    net.connect(a.id, b.id);
    const iface = a.getInterface('eth0')!;
    iface.send({
      srcMac: iface.mac, dstMac: '33:33:ff:00:00:02', payload: {
        kind: 'ipv6', src, dst: parseIpv6('ff02::1:ff00:2')!, hopLimit: 64,
        icmpv6: { type: 'ndp-ns', code: 0, target, senderMac: iface.mac },
      },
    });
    net.scheduler.advanceTo(1000);
    expect(b.ndpTable.has(src)).toBe(false);
    expect(net.traceLog.some((event) => event.action === 'ndp-na')).toBe(false);
  });

  it('changes Connect to Disconnect, rejects occupied ports and keeps topology consistent', () => {
    const net = new Network();
    const a = createDevice(net, 'host');
    const b = createDevice(net, 'switch');
    const c = createDevice(net, 'host');
    const portAction = () => resolvePortPairAction(a, b, 'eth0', 'p2');
    expect(portAction().action).toBe('connect');
    const link = net.connect(a.id, b.id, { aIface: 'eth0', bIface: 'p2' });
    expect(selectDefaultPortPair(a, b)).toEqual({ aPort: 'eth0', bPort: 'p2' });
    expect(portAction()).toMatchObject({ action: 'disconnect', link });
    expect(resolvePortPairAction(c, b, 'eth0', 'p2')).toMatchObject({ action: 'blocked', occupied: [link] });
    expect(() => net.connect(c.id, b.id, { aIface: 'eth0', bIface: 'p3', id: link.id }))
      .toThrow(/already in use/);
    expect(c.getInterface('eth0')?.link).toBeNull();
    net.disconnect(link.id);
    expect(portAction().action).toBe('connect');
    net.connect(a.id, b.id, { aIface: 'eth0', bIface: 'p2' });
    net.removeDevice(b.id);
    expect(a.getInterface('eth0')?.link).toBeNull();
    expect(net.links.size).toBe(0);
  });

  it('blocks incorrect Wi-Fi pairs and allows a redundant link with Spanning Tree enabled', () => {
    const net = new Network();
    const a = createDevice(net, 'switch') as SwitchDevice;
    const b = createDevice(net, 'switch') as SwitchDevice;
    const ap = createDevice(net, 'ap');
    const otherAp = createDevice(net, 'ap');
    const pc = createDevice(net, 'host');
    expect(resolvePortPairAction(pc, ap, 'eth0', 'wlan1').action).toBe('blocked');
    expect(resolvePortPairAction(ap, otherAp, 'wlan1', 'wlan1').action).toBe('blocked');
    expect(() => net.connect(ap.id, otherAp.id, { aIface: 'wlan1', bIface: 'wlan1' })).toThrow(/access point/);
    net.connect(a.id, b.id, { aIface: 'p1', bIface: 'p1' });
    expect(resolvePortPairAction(a, b, 'p2', 'p2').action).toBe('blocked');
    a.enableStp(true);
    b.enableStp(true);
    expect(resolvePortPairAction(a, b, 'p2', 'p2').action).toBe('connect');
    net.connect(a.id, b.id, { aIface: 'p2', bIface: 'p2' });
    net.scheduler.advanceTo(6000);
    expect([a, b].some((sw) => sw.getStpPort('p2').state === 'blocking')).toBe(true);
  });

  it.each(['L10', 'L12'])('rejects manually assigned addresses in DHCP lab %s', (id) => {
    const { network, lab } = buildLabNetwork(id);
    const h1 = network.devices.get('H1') as IpDevice;
    const h2 = network.devices.get('H2') as IpDevice;
    const server = network.devices.get('SRV1') as IpDevice;
    server.dhcpServer!.enabled = true;
    if (id === 'L10') {
      h1.setIp('eth0', parseIp('192.168.10.51')!, 24);
      h2.setIp('eth0', parseIp('192.168.10.52')!, 24);
    } else {
      h1.wifiClient = { ssid: 'KONEK-Lab', passphrase: 'konek2026' };
      h1.setIp('wlan0', parseIp('192.168.30.51')!, 24);
    }
    expect(gradeLab(network, lab).allPassed).toBe(false);
  });

  it('rejects L14 when the active path works but the alternate path is broken', () => {
    const { network, lab } = buildLabNetwork('L14');
    (network.devices.get('R1') as IpDevice).enableOspf(true, 0);
    expect(gradeLab(network, lab).allPassed).toBe(true);
    expect(network.links.has('R1:g0/2-R3:g0/2')).toBe(true);
    network.disconnect('R2:g0/1-R3:g0/1');
    expect(gradeLab(network, lab).allPassed).toBe(false);
  });

  it('rejects L18 if the configured secure port is outside the working path', () => {
    const { network, lab } = buildLabNetwork('L18');
    const sw = network.devices.get('S1') as SwitchDevice;
    sw.enablePortSecurity('p1', true);
    expect(gradeLab(network, lab).allPassed).toBe(true);
    expect(sw.getPortSecurity('p1').violationCount).toBe(0);
    expect(sw.getInterface('p1')?.operationalUp).toBe(true);
    network.disconnect('H1:eth0-S1:p1');
    network.connect('H1', 'S1', { aIface: 'eth0', bIface: 'p4' });
    expect(gradeLab(network, lab).allPassed).toBe(false);
  });
});
