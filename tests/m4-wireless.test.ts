import { describe, expect, it } from 'vitest';
import {
  ApDevice,
  IpDevice,
  Network,
  ServerDevice,
  createDevice,
  parseAndRestoreProject,
  parseIp,
  serializeNetwork,
  type IcmpEvent,
} from '../src/engine';
import { HostCliSession, IosCliSession } from '../src/commands';
import { ALL_LABS, buildLabNetwork, gradeLab } from '../src/labs';

const ip = (s: string) => parseIp(s)!;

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

describe('M4 Slice 4A: Wireless Access Point, Host wlan0 & Wi-Fi links', () => {
  it('enforces medium compatibility, SSID/WPA2 matching, radio toggle, and wired bridging', () => {
    const net = new Network();
    const ap = createDevice(net, 'ap', { id: 'AP1', name: 'AP1' }) as ApDevice;
    createDevice(net, 'switch', { id: 'S1', name: 'S1' });
    const srv = createDevice(net, 'server', { id: 'SRV1', name: 'SRV1' }) as ServerDevice;
    const h1 = createDevice(net, 'host', { id: 'H1', name: 'H1' }) as IpDevice;
    const h2 = createDevice(net, 'host', { id: 'H2', name: 'H2' }) as IpDevice;

    ap.ssid = 'Campus-WiFi';
    ap.wifiSecurity = 'wpa2';
    ap.wifiPassphrase = 'secret-key';
    ap.wifiChannel = 11;

    srv.setIp('eth0', ip('192.168.50.2'), 24);
    srv.dhcpServer = {
      enabled: true,
      rangeStart: ip('192.168.50.100'),
      rangeEnd: ip('192.168.50.110'),
      router: null,
      dns: null,
      leases: new Map(),
    };
    h2.setIp('eth0', ip('192.168.50.20'), 24);

    // Reject linking wired eth0 directly to wireless wlan1
    expect(() => net.connect('H1', 'AP1', { aIface: 'eth0', bIface: 'wlan1' })).toThrow(/Ethernet.*Wi-Fi/);

    net.connect('SRV1', 'S1', { aIface: 'eth0', bIface: 'p1' });
    net.connect('H2', 'S1', { aIface: 'eth0', bIface: 'p2' });
    net.connect('AP1', 'S1', { aIface: 'eth0', bIface: 'p3' });
    const wifiLink = net.connect('H1', 'AP1');
    expect(wifiLink.medium).toBe('wifi');

    // Wrong SSID initially -> unassociated
    h1.wifiClient = { ssid: 'OtherNet', passphrase: 'secret-key' };
    expect(h1.getInterface('wlan0')!.operationalUp).toBe(false);
    expect(wifiLink.associationStatus.ok).toBe(false);

    // Right SSID, wrong WPA2 passphrase -> unassociated
    h1.wifiClient = { ssid: 'Campus-WiFi', passphrase: 'wrong' };
    expect(h1.getInterface('wlan0')!.operationalUp).toBe(false);

    // Matching SSID + passphrase -> associates and bridges DHCP + ICMP to wired H2
    const cli = new HostCliSession(h1);
    const out = runCli(cli, net, ['wifi connect Campus-WiFi secret-key', 'ipconfig /renew']);
    expect(out).toContain('DHCPACK: bound 192.168.50.');
    expect(h1.getInterface('wlan0')!.operationalUp).toBe(true);
    expect(pingOnce(net, h1, ip('192.168.50.20'))).toBe(true);
    expect(net.traceLog.some((e) => e.medium === 'wifi' && e.ssid === 'Campus-WiFi')).toBe(true);

    // AP CLI show wireless
    const apCli = new IosCliSession(ap);
    const apOut = runCli(apCli, net, ['enable', 'show wireless']);
    expect(apOut).toContain('SSID     : Campus-WiFi');
    expect(apOut).toContain('ASSOCIATED');

    // Disabling AP radio drops association and breaks ping
    ap.wifiEnabled = false;
    expect(h1.getInterface('wlan0')!.operationalUp).toBe(false);
    expect(pingOnce(net, h1, ip('192.168.50.20'))).toBe(false);
    ap.wifiEnabled = true;

    // Save/restore round-trip preserves AP & client Wi-Fi settings
    const raw = JSON.stringify(serializeNetwork(net, { AP1: { x: 10, y: 20 } }));
    const restored = parseAndRestoreProject(raw);
    const rAp = restored.network.devices.get('AP1') as ApDevice;
    const rH1 = restored.network.devices.get('H1') as IpDevice;
    expect(rAp.ssid).toBe('Campus-WiFi');
    expect(rAp.wifiSecurity).toBe('wpa2');
    expect(rAp.wifiChannel).toBe(11);
    expect(rH1.getInterface('wlan0')!.operationalUp).toBe(true);
    expect(rH1.getInterface('wlan0')!.ip).toBeNull();
    expect(rH1.dhcpClientPort).toBe('wlan0');
    restored.network.scheduler.advanceTo(3000);
    expect(rH1.dhcpBinding?.address).toBe(srv.dhcpServer.leases.get(h1.getInterface('wlan0')!.mac));
    expect(pingOnce(restored.network, rH1, ip('192.168.50.20'))).toBe(true);
  });

  it('grades Lab L12 cleanly before and after student wireless configuration', () => {
    expect(ALL_LABS.some((l) => l.id === 'L12')).toBe(true);
    const { lab, network } = buildLabNetwork('L12');
    expect(gradeLab(network, lab).allPassed).toBe(false);

    const h1 = network.devices.get('H1') as IpDevice;
    const cli = new HostCliSession(h1);
    runCli(cli, network, ['wifi connect KONEK-Lab konek2026', 'ipconfig /renew']);

    const after = gradeLab(network, lab);
    expect(after.allPassed).toBe(true);
  });
});
