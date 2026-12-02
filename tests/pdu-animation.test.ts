import { describe, expect, it } from 'vitest';
import {
  ApDevice,
  Host,
  IpDevice,
  Network,
  SwitchDevice,
  createDevice,
  parseIp,
  parseIpv6,
  sendSimplePdu,
  type PduResult,
  type WireTransfer,
} from '../src/engine';
import { IosCliSession } from '../src/commands';
import { buildLabNetwork } from '../src/labs';
import { WirePlaybackQueue } from '../src/app/wirePlayback';

const ip = (s: string) => parseIp(s)!;
const ip6 = (s: string) => parseIpv6(s)!;

describe('Simple PDU Probe & Wired/Wireless Animated Wire Transfers', () => {
  it.each([['PC1', 'PC2'], ['PC2', 'PC1']])('animates the request and reply through S1 from %s to %s', (src, dst) => {
    const net = new Network();
    createDevice(net, 'switch', { id: 'S1', name: 'S1' });
    for (const [i, name] of ['PC1', 'PC2'].entries()) {
      const pc = createDevice(net, 'host', { id: name, name }) as Host;
      net.connect(name, 'S1', { aIface: 'eth0', bIface: `p${i + 1}` });
      pc.setIp('eth0', ip(`192.168.1.${(i + 1) * 10}`), 24);
    }
    const queue = new WirePlaybackQueue();
    net.onWireTransfer = t => queue.enqueue(t, true);
    const probe = () => {
      sendSimplePdu(net, src, dst, () => {});
      net.scheduler.advanceTo(net.now + 5000);
      const hops = [];
      while (queue.length) {
        for (const t of queue.nextBatch()) hops.push([t.kind, t.fromDeviceId, t.toDeviceId]);
      }
      return hops;
    };
    const roundTrip = (kind: string) => [[kind, src, 'S1'], [kind, 'S1', dst], [kind, dst, 'S1'], [kind, 'S1', src]];
    expect(probe()).toEqual([...roundTrip('arp'), ...roundTrip('icmp')]);
    expect(probe()).toEqual(roundTrip('icmp'));
  });

  it('delivers real ICMP across both Wi-Fi and wired Ethernet hops and records ordered transfers', () => {
    const net = new Network();
    const h1 = createDevice(net, 'host', { id: 'H1', name: 'H1' }) as Host;
    const ap1 = createDevice(net, 'ap', { id: 'AP1', name: 'AP1' }) as ApDevice;
    const s1 = createDevice(net, 'switch', { id: 'S1', name: 'S1' }) as SwitchDevice;
    const h2 = createDevice(net, 'host', { id: 'H2', name: 'H2' }) as Host;

    ap1.ssid = 'CAMPUS-NET';
    ap1.wifiSecurity = 'wpa2';
    ap1.wifiPassphrase = 'secret123';
    h1.wifiClient = { ssid: 'CAMPUS-NET', passphrase: 'secret123' };

    net.connect(h1.id, ap1.id, { aIface: 'wlan0', bIface: 'wlan1' });
    net.connect(ap1.id, s1.id, { aIface: 'eth0', bIface: 'p1' });
    net.connect(s1.id, h2.id, { aIface: 'p2', bIface: 'eth0' });

    h1.setIp('wlan0', ip('10.10.10.10'), 24);
    h2.setIp('eth0', ip('10.10.10.20'), 24);

    const transfers: WireTransfer[] = [];
    net.onWireTransfer = (t) => transfers.push(t);

    let result: PduResult | null = null;
    sendSimplePdu(net, h1.id, h2.id, (r) => {
      result = r;
    });

    net.scheduler.advanceTo(net.scheduler.now + 5_000);

    expect(result).not.toBeNull();
    expect(result!.ok).toBe(true);
    expect(result!.protocol).toBe('ICMP');
    expect(result!.summary).toContain('✓ Delivered: H1 → H2');

    const wifiHops = transfers.filter((t) => net.links.get(t.linkId)?.medium === 'wifi');
    const wiredHops = transfers.filter((t) => net.links.get(t.linkId)?.medium === 'ethernet');
    expect(wifiHops.some((t) => t.kind === 'icmp' && t.fromDeviceId === 'H1' && t.toDeviceId === 'AP1')).toBe(
      true,
    );
    expect(wifiHops.some((t) => t.kind === 'icmp' && t.fromDeviceId === 'AP1' && t.toDeviceId === 'H1')).toBe(
      true,
    );
    expect(wiredHops.some((t) => t.kind === 'icmp' && t.fromDeviceId === 'AP1' && t.toDeviceId === 'S1')).toBe(
      true,
    );
    expect(wiredHops.some((t) => t.kind === 'icmp' && t.fromDeviceId === 'S1' && t.toDeviceId === 'H2')).toBe(
      true,
    );
    expect(wiredHops.some((t) => t.kind === 'icmp' && t.fromDeviceId === 'S1' && t.toDeviceId === 'AP1')).toBe(
      true,
    );
  });

  it('attributes Firewall ACL drop to the exact dropping device (L15)', () => {
    const { network } = buildLabNetwork('L15');
    const fw = network.devices.get('FW1') as IpDevice;
    const fwCli = new IosCliSession(fw);
    for (const cmd of ['enable', 'conf t', 'access-list deny icmp any any', 'end']) {
      fwCli.exec(cmd, { write: () => {} }, () => {});
    }

    let result: PduResult | null = null;
    sendSimplePdu(network, 'H1', 'SRV1', (r) => {
      result = r;
    });

    network.scheduler.advanceTo(network.scheduler.now + 5_000);

    expect(result).not.toBeNull();
    expect(result!.ok).toBe(false);
    expect(result!.dropDeviceId).toBe('FW1');
    expect(result!.dropDeviceName).toBe('FW1');
    expect(result!.summary).toContain('✗ Dropped at FW1');
  });

  it('falls back to ICMPv6 when IPv6 is configured without IPv4', () => {
    const net = new Network();
    const h1 = createDevice(net, 'host', { id: 'H1', name: 'H1' }) as Host;
    const h2 = createDevice(net, 'host', { id: 'H2', name: 'H2' }) as Host;

    net.connect(h1.id, h2.id, { aIface: 'eth0', bIface: 'eth0' });
    h1.setIpv6('eth0', ip6('2001:db8:1::10'), 64);
    h2.setIpv6('eth0', ip6('2001:db8:1::20'), 64);

    let result: PduResult | null = null;
    sendSimplePdu(net, h1.id, h2.id, (r) => {
      result = r;
    });

    net.scheduler.advanceTo(net.scheduler.now + 5_000);

    expect(result).not.toBeNull();
    expect(result!.ok).toBe(true);
    expect(result!.protocol).toBe('ICMPv6');
    expect(result!.summary).toContain('2001:db8:1::20');
  });

  it('rejects Layer-2 switches and access points with an informative message and zero wire traffic', () => {
    const net = new Network();
    const h1 = createDevice(net, 'host', { id: 'H1', name: 'H1' }) as Host;
    const s1 = createDevice(net, 'switch', { id: 'S1', name: 'S1' }) as SwitchDevice;
    net.connect(h1.id, s1.id, { aIface: 'eth0', bIface: 'p1' });
    h1.setIp('eth0', ip('192.168.1.10'), 24);

    const transfers: WireTransfer[] = [];
    net.onWireTransfer = (t) => transfers.push(t);

    let result: PduResult | null = null;
    sendSimplePdu(net, h1.id, s1.id, (r) => {
      result = r;
    });

    expect(result).not.toBeNull();
    expect(result!.ok).toBe(false);
    expect(result!.summary).toContain('no IP address');
    expect(transfers.length).toBe(0);
  });
});
