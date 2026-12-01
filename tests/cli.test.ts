import { describe, expect, it } from 'vitest';
import {
  Host,
  Network,
  RouterDevice,
  SwitchDevice,
  createDevice,
  parseCidr,
  parseIp,
} from '../src/engine';
import { createCliSession, type CliSession } from '../src/commands';

const ip = (s: string) => parseIp(s)!;

function runCmd(net: Network, sess: CliSession, line: string, advance = 10_000): string {
  const out: string[] = [];
  let finished = false;
  sess.exec(line, { write: (s) => out.push(s) }, () => {
    finished = true;
  });
  net.scheduler.advanceTo(net.scheduler.now + advance);
  expect(finished).toBe(true);
  return out.join('');
}

describe('Host PC CLI', () => {
  it('supports ipconfig, ping, arp -a, help and rejects invalid commands', () => {
    const net = new Network();
    const h1 = createDevice(net, 'host', { id: 'H1', name: 'H1' }) as Host;
    const h2 = createDevice(net, 'host', { id: 'H2', name: 'H2' }) as Host;
    net.connect(h1.id, h2.id, { aIface: 'eth0', bIface: 'eth0' });
    h1.setIp('eth0', ip('192.168.10.10'), 24);
    h2.setIp('eth0', ip('192.168.10.20'), 24);
    h1.addRoute(0, 0, ip('192.168.10.1'));

    const cli = createCliSession(h1);
    expect(cli.getMode()).toBe('pc');
    expect(cli.getPrompt()).toBe('H1> ');

    const cfg = runCmd(net, cli, 'ipconfig');
    expect(cfg).toContain('192.168.10.10/24');
    expect(cfg).toContain('255.255.255.0');
    expect(cfg).toContain('192.168.10.1');

    const pingOut = runCmd(net, cli, 'ping -c 2 192.168.10.20');
    expect(pingOut).toContain('Reply from 192.168.10.20: seq=1 ttl=64');
    expect(pingOut).toContain('2 packets transmitted, 2 received, 0% packet loss');

    const arpOut = runCmd(net, cli, 'arp -a');
    expect(arpOut).toContain('192.168.10.20');

    expect(runCmd(net, cli, 'help')).toContain('ipconfig');
    expect(runCmd(net, cli, 'ping 256.0.0.1')).toContain('invalid IPv4 address');
    expect(runCmd(net, cli, 'enable')).toContain('Unknown command');
  });
});

describe('Router and Switch IOS-style CLI', () => {
  it('enforces modes, configures router interfaces and static routes, and renders show outputs', () => {
    const net = new Network();
    const h1 = createDevice(net, 'host', { id: 'H1', name: 'H1' }) as Host;
    const r1 = createDevice(net, 'router', { id: 'R1', name: 'R1' }) as RouterDevice;
    const r2 = createDevice(net, 'router', { id: 'R2', name: 'R2' }) as RouterDevice;
    const h2 = createDevice(net, 'host', { id: 'H2', name: 'H2' }) as Host;

    net.connect(h1.id, r1.id, { aIface: 'eth0', bIface: 'g0/0' });
    net.connect(r1.id, r2.id, { aIface: 'g0/1', bIface: 'g0/0' });
    net.connect(r2.id, h2.id, { aIface: 'g0/1', bIface: 'eth0' });
    h1.setIp('eth0', ip('192.168.10.10'), 24);
    h1.addRoute(0, 0, ip('192.168.10.1'));
    h2.setIp('eth0', ip('192.168.20.20'), 24);
    h2.addRoute(0, 0, ip('192.168.20.1'));

    const cli1 = createCliSession(r1);
    expect(cli1.getPrompt()).toBe('R1> ');
    expect(runCmd(net, cli1, 'configure terminal')).toContain('Invalid command');
    runCmd(net, cli1, 'enable');
    expect(cli1.getPrompt()).toBe('R1# ');
    runCmd(net, cli1, 'configure terminal');
    expect(cli1.getPrompt()).toBe('R1(config)# ');

    expect(runCmd(net, cli1, 'hostname CoreR1')).toBe('');
    expect(cli1.getPrompt()).toBe('CoreR1(config)# ');
    expect(runCmd(net, cli1, 'interface g9/9')).toContain('Invalid interface');

    runCmd(net, cli1, 'interface g0/0');
    expect(cli1.getPrompt()).toBe('CoreR1(config-if)# ');
    expect(runCmd(net, cli1, 'ip address 192.168.10.0 255.255.255.0')).toContain('network or broadcast');
    expect(runCmd(net, cli1, 'ip address 192.168.10.1 255.0.255.0')).toContain('noncontiguous');
    expect(runCmd(net, cli1, 'ip address 192.168.10.1 255.255.255.0')).toBe('');
    runCmd(net, cli1, 'no shutdown');
    runCmd(net, cli1, 'exit');

    runCmd(net, cli1, 'interface g0/1');
    runCmd(net, cli1, 'ip address 10.0.0.1 255.255.255.252');
    runCmd(net, cli1, 'exit');

    // Configure R2 so 10.0.0.2 is operational
    const c2 = parseCidr('10.0.0.2/30')!;
    r2.setIp('g0/0', c2.addr, c2.prefix);
    r2.setIp('g0/1', ip('192.168.20.1'), 24);
    r2.addRoute(ip('192.168.10.0'), 24, ip('10.0.0.1'));

    // Reject host bits set in network address
    expect(runCmd(net, cli1, 'ip route 192.168.20.5 255.255.255.0 10.0.0.2')).toContain('host bits');
    expect(runCmd(net, cli1, 'ip route 192.168.20.0 255.255.255.0 10.0.0.2')).toBe('');
    runCmd(net, cli1, 'end');
    expect(cli1.getPrompt()).toBe('CoreR1# ');

    const brief = runCmd(net, cli1, 'show ip interface brief');
    expect(brief).toContain('g0/0                   192.168.10.1    up                    up');
    const rt = runCmd(net, cli1, 'show ip route');
    expect(rt).toContain('S    192.168.20.0/24 via 10.0.0.2');
    const running = runCmd(net, cli1, 'show running-config');
    expect(running).toContain('hostname CoreR1');
    expect(running).toContain('ip route 192.168.20.0 255.255.255.0 10.0.0.2');

    expect(runCmd(net, cli1, 'copy running-config startup-config')).toContain('[OK]');
    expect(r1.startupConfig).toBe(running);

    const pingOut = runCmd(net, cli1, 'ping -c 1 192.168.20.20');
    expect(pingOut).toContain('1 packets transmitted, 1 received');

    // Test shutdown and no shutdown
    runCmd(net, cli1, 'conf t');
    runCmd(net, cli1, 'interface g0/1');
    runCmd(net, cli1, 'shutdown');
    runCmd(net, cli1, 'end');
    expect(runCmd(net, cli1, 'show ip interface brief')).toContain('administratively down');
    expect(runCmd(net, cli1, 'ping -c 1 192.168.20.20')).toContain('Network is unreachable');
  });

  it('supports switch MAC table display and rejects L3 interface IP on switch ports', () => {
    const net = new Network();
    const h1 = createDevice(net, 'host', { id: 'H1', name: 'H1' }) as Host;
    const sw = createDevice(net, 'switch', { id: 'S1', name: 'S1' }) as SwitchDevice;
    const h2 = createDevice(net, 'host', { id: 'H2', name: 'H2' }) as Host;
    net.connect(h1.id, sw.id, { aIface: 'eth0', bIface: 'p1' });
    net.connect(sw.id, h2.id, { aIface: 'p2', bIface: 'eth0' });
    h1.setIp('eth0', ip('192.168.10.10'), 24);
    h2.setIp('eth0', ip('192.168.10.20'), 24);

    const h1Cli = createCliSession(h1);
    runCmd(net, h1Cli, 'ping -c 1 192.168.10.20');

    const swCli = createCliSession(sw);
    runCmd(net, swCli, 'enable');
    const macOut = runCmd(net, swCli, 'show mac address-table');
    expect(macOut).toContain(h1.getInterface('eth0')!.mac);
    expect(macOut).toContain('p1');

    runCmd(net, swCli, 'conf t');
    runCmd(net, swCli, 'interface p1');
    expect(runCmd(net, swCli, 'ip address 192.168.10.1 255.255.255.0')).toContain('not supported');
  });
});
