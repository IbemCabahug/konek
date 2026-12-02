import { describe, expect, it } from 'vitest';
import { Host, IpDevice, Network, RouterDevice, SwitchDevice, createDevice, parseIp } from '../src/engine';
import { IosCliSession, createCliSession } from '../src/commands';
import { OUTAGE_SCENARIO_COUNT, generateRandomOutage, gradeLab } from '../src/labs';
import { computeSubnetInfo } from '../src/app/SubnetDrillModal';

const ip = (s: string) => parseIp(s)!;

function execLines(cli: ReturnType<typeof createCliSession>, net: Network, lines: string[]): string {
  let out = '';
  for (const line of lines) {
    cli.exec(line, { write: (s) => (out += s) }, () => {});
    net.scheduler.advanceTo(net.scheduler.now + 2_000);
  }
  return out;
}

describe('v1.0 Release Polish: IOS CDP/Save/Reload, Random Outage & Subnet Calculator', () => {
  it('supports show cdp neighbors, write memory, show startup-config, and reload config rollback', () => {
    const net = new Network();
    const h1 = createDevice(net, 'host', { id: 'H1', name: 'H1' }) as Host;
    const sw = createDevice(net, 'switch', { id: 'SW1', name: 'SW1' }) as SwitchDevice;
    const r1 = createDevice(net, 'router', { id: 'R1', name: 'R1' }) as RouterDevice;

    net.connect(h1.id, sw.id, { aIface: 'eth0', bIface: 'p1' });
    net.connect(sw.id, r1.id, { aIface: 'p2', bIface: 'g0/0' });
    r1.setIp('g0/0', ip('10.0.0.1'), 24);

    const rCli = new IosCliSession(r1);
    const cdp = execLines(rCli, net, ['show cdp neighbors']);
    expect(cdp).toContain('SW1');
    expect(cdp).toContain('g0/0');
    expect(cdp).toContain('p2');

    // Save startup-config via write memory
    const wrOut = execLines(rCli, net, ['enable', 'write memory']);
    expect(wrOut).toContain('Building configuration...');
    expect(wrOut).toContain('[OK]');
    expect(r1.startupConfig).toContain('10.0.0.1');

    // Unsaved edits to hostname & interface should revert upon reload
    execLines(rCli, net, [
      'conf t',
      'hostname TempRouter',
      'interface g0/0',
      'ip address 10.99.99.1 255.255.255.0',
      'shutdown',
      'end',
    ]);
    expect(r1.name).toBe('TempRouter');
    expect(r1.getInterface('g0/0')!.up).toBe(false);

    const reloadOut = execLines(rCli, net, ['reload']);
    expect(reloadOut).toContain('[OK] Reload complete.');
    expect(rCli.getMode()).toBe('user');
    expect(r1.name).toBe('R1');
    expect(r1.getInterface('g0/0')!.up).toBe(true);
    expect(r1.getInterface('g0/0')!.ip?.addr).toBe(ip('10.0.0.1'));
  });

  it('generates 6 distinct Random Outage challenges that transition from FAIL to PASS when fixed', () => {
    for (let i = 0; i < OUTAGE_SCENARIO_COUNT; i++) {
      const { lab, network } = generateRandomOutage(i);
      expect(lab.id).toBe(`OUTAGE-${i + 1}`);
      expect(gradeLab(network, lab).allPassed).toBe(false);

      if (i === 0) {
        network.devices.get('R1')!.getInterface('g0/1')!.up = true;
      } else if (i === 1) {
        const h1 = network.devices.get('H1') as Host;
        h1.delRoute(0, 0);
        h1.addRoute(0, 0, ip('192.168.10.1'));
      } else if (i === 2) {
        (network.devices.get('R2') as IpDevice).addRoute(ip('192.168.10.0'), 24, ip('10.0.0.1'));
      } else if (i === 3) {
        (network.devices.get('LAPTOP1') as Host).wifiClient = {
          ssid: 'OFFICE-WiFi',
          passphrase: 'office2026',
        };
      } else if (i === 4) {
        const fw = network.devices.get('FW1') as IpDevice;
        fw.fw.filter.forward.rules = [];
      } else if (i === 5) {
        (network.devices.get('S1') as SwitchDevice).setAccessVlan('p2', 1);
      }

      expect(gradeLab(network, lab).results.filter((r) => !r.pass)).toEqual([]);
      expect(gradeLab(network, lab).allPassed).toBe(true);
    }
  });

  it('computes accurate IPv4 CIDR subnet properties and rejects invalid inputs', () => {
    const s26 = computeSubnetInfo('192.168.50.70/26');
    expect(s26).not.toBeNull();
    expect(s26!.network).toBe('192.168.50.64');
    expect(s26!.broadcast).toBe('192.168.50.127');
    expect(s26!.mask).toBe('255.255.255.192');
    expect(s26!.firstUsable).toBe('192.168.50.65');
    expect(s26!.lastUsable).toBe('192.168.50.126');
    expect(s26!.usableHosts).toBe(62);

    const s30 = computeSubnetInfo('10.0.0.2/30');
    expect(s30!.usableHosts).toBe(2);
    expect(s30!.mask).toBe('255.255.255.252');

    expect(computeSubnetInfo('not-a-cidr')).toBeNull();
    expect(computeSubnetInfo('192.168.1.1/33')).toBeNull();
  });
});
