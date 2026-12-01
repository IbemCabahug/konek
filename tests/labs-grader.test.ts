import { describe, expect, it } from 'vitest';
import { Host, IpDevice, parseIp } from '../src/engine';
import { createCliSession } from '../src/commands';
import { MVP_LABS, buildLabNetwork, gradeLab } from '../src/labs';

const ip = (s: string) => parseIp(s)!;

function runCli(dev: IpDevice, lines: string[]) {
  const cli = createCliSession(dev);
  for (const line of lines) {
    cli.exec(line, { write: () => {} }, () => {});
  }
}

describe('Offline MVP Labs Catalog & Isolated Grader', () => {
  it('fails initial states for all 5 MVP labs', () => {
    for (const def of MVP_LABS) {
      const { lab, network } = buildLabNetwork(def.id);
      const report = gradeLab(network, lab);
      expect(report.allPassed).toBe(false);
    }
  });

  it('passes L01 and preserves live ARP cache when running coldArpExchange', () => {
    const { lab, network } = buildLabNetwork('L01');
    const h1 = network.devices.get('H1') as Host;
    const h2 = network.devices.get('H2') as Host;
    const s1 = network.devices.get('S1')!;
    network.connect(s1.id, h2.id, { id: 'S1:p2-H2:eth0', aIface: 'p2', bIface: 'eth0' });
    h1.setIp('eth0', ip('192.168.10.10'), 24);
    h2.setIp('eth0', ip('192.168.10.20'), 24);

    // Warm H1 ARP cache first
    h1.sendEcho(ip('192.168.10.20'), 1, 1);
    network.scheduler.advanceTo(10_000);
    expect(h1.arpTable.size).toBe(1);

    const report = gradeLab(network, lab);
    expect(report.allPassed).toBe(true);
    // Live ARP cache must NOT be wiped by grader
    expect(h1.arpTable.size).toBe(1);
  });

  it('passes L02, L03, L04, and L05 after real repairs', () => {
    // L02
    {
      const { lab, network } = buildLabNetwork('L02');
      (network.devices.get('H2') as Host).setIp('eth0', ip('192.168.10.20'), 24);
      expect(gradeLab(network, lab).allPassed).toBe(true);
    }
    // L03
    {
      const { lab, network } = buildLabNetwork('L03');
      runCli(network.devices.get('R1') as IpDevice, [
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
      (network.devices.get('H1') as Host).addRoute(0, 0, ip('192.168.10.1'));
      (network.devices.get('H2') as Host).addRoute(0, 0, ip('192.168.20.1'));
      expect(gradeLab(network, lab).allPassed).toBe(true);
    }
    // L04
    {
      const { lab, network } = buildLabNetwork('L04');
      runCli(network.devices.get('R1') as IpDevice, [
        'enable',
        'configure terminal',
        'ip route 192.168.20.0 255.255.255.0 10.0.0.2',
        'end',
      ]);
      runCli(network.devices.get('R2') as IpDevice, [
        'enable',
        'configure terminal',
        'ip route 192.168.10.0 255.255.255.0 10.0.0.1',
        'end',
      ]);
      expect(gradeLab(network, lab).allPassed).toBe(true);
    }
    // L05
    {
      const { lab, network } = buildLabNetwork('L05');
      runCli(network.devices.get('R1') as IpDevice, [
        'enable',
        'configure terminal',
        'interface g0/1',
        'no shutdown',
        'end',
      ]);
      expect(gradeLab(network, lab).allPassed).toBe(true);
    }
  });
});
