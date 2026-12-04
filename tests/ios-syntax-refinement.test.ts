import { describe, expect, it } from 'vitest';
import { IosCliSession } from '../src/commands';
import { IpDevice, Network, SwitchDevice, createDevice, parseIp } from '../src/engine';

function command(cli: IosCliSession, ...lines: string[]): string {
  let output = '';
  for (const line of lines) {
    cli.exec(line, { write: (text) => { output += text; } }, () => {});
  }
  return output;
}

describe('IOS-style configuration subset', () => {
  it('enters routing configuration, identifies legacy defaults, and rejects unmodeled selectors', () => {
    const router = createDevice(new Network(), 'router') as IpDevice;
    const cli = new IosCliSession(router);
    command(cli, 'enable', 'configure terminal');
    expect(command(cli, 'router rip bogus')).toContain('Usage');
    expect(router.ripEnabled).toBe(false);

    expect(command(cli, 'router rip')).toContain('KONEK');
    expect(cli.getMode()).toBe('config-router');
    expect(cli.getPrompt()).toContain('(config-router)');
    expect(command(cli, 'version 2', 'no auto-summary')).toContain('already');
    expect(command(cli, 'version 1')).toContain('only RIPv2');
    expect(command(cli, 'network 10.0.0.0')).toContain('interface selection');
    command(cli, 'exit', 'no router rip');
    expect(router.ripEnabled).toBe(false);

    expect(command(cli, 'router ospf 2')).toContain('process ID 1');
    expect(router.ospfEnabled).toBe(false);
    command(cli, 'router ospf 1', 'router-id 1.2.3.4');
    expect(router.ospfRouterId).toBe('1.2.3.4');
    expect(command(cli, 'network 10.0.0.0 0.255.255.255 area 0')).toContain('interface selection');
    expect(command(cli, 'do show ip protocols')).toContain('Area 0');
    command(cli, 'end');
    expect(cli.getMode()).toBe('privileged');
  });

  it('uses GigabitEthernet aliases and preserves unrelated settings on startup config replay', () => {
    const router = createDevice(new Network(), 'router') as IpDevice;
    const cli = new IosCliSession(router);
    expect(command(cli, 'enable', 'conf t', 'interface GigabitEthernet 0/0')).toBe('');
    expect(cli.getMode()).toBe('config-if');
    command(cli, 'ip address 192.0.2.1 255.255.255.0', 'exit', 'interface Gi0/0.10');
    expect(cli.getMode()).toBe('config-if');
    command(cli, 'encapsulation dot1q 10', 'exit', 'router rip', 'exit', 'router ospf', 'router-id 1.2.3.4', 'exit');
    command(cli, 'access-list deny icmp any any', 'end', 'write memory', 'reload');
    expect(router.getInterface('g0/0')?.ip?.addr).toBe(parseIp('192.0.2.1'));
    expect(router.getInterface('g0/0.10')?.vlanId).toBe(10);
    expect(router.ripEnabled).toBe(true);
    expect(router.ospfEnabled).toBe(true);
    expect(router.ospfRouterId).toBe('1.2.3.4');
    expect(router.fw.filter.forward.rules).toHaveLength(1);
  });

  it('protects a static route when removal names a different next hop', () => {
    const net = new Network();
    const router = createDevice(net, 'router') as IpDevice;
    const peer = createDevice(net, 'host');
    net.connect(router.id, peer.id, { aIface: 'g0/0', bIface: 'eth0' });
    const cli = new IosCliSession(router);
    command(cli, 'enable', 'conf t', 'interface g0/0', 'ip address 192.0.2.1 255.255.255.0', 'exit');
    command(cli, 'ip route 198.51.100.0 255.255.255.0 192.0.2.2');
    expect(router.staticRoutes).toHaveLength(1);
    expect(command(cli, 'no ip route 198.51.100.0 255.255.255.0 192.0.2.3')).toContain('not found');
    expect(router.staticRoutes).toHaveLength(1);
    command(cli, 'no ip route 198.51.100.0 255.255.255.0 192.0.2.2');
    expect(router.staticRoutes).toHaveLength(0);
  });

  it('rejects hexadecimal VLAN IDs and identifies single-tree STP syntax', () => {
    const sw = createDevice(new Network(), 'switch') as SwitchDevice;
    const cli = new IosCliSession(sw);
    command(cli, 'enable', 'conf t');
    expect(command(cli, 'vlan 0x10')).toContain('Invalid VLAN');
    expect(sw.createdVlans.has(16)).toBe(false);
    expect(command(cli, 'spanning-tree mode rapid-pvst')).toContain('single-tree');
    expect(sw.stpEnabled).toBe(false);
    command(cli, 'spanning-tree mode stp');
    expect(sw.stpEnabled).toBe(true);
    command(cli, 'interface p1');
    expect(command(cli, 'switchport trunk allowed vlan 1-0x10')).toContain('Invalid');
  });

  it('shows the administrative and error-disabled states and preserves learned addresses on no-op enable', () => {
    const net = new Network();
    const sw = createDevice(net, 'switch') as SwitchDevice;
    const peer = createDevice(net, 'host');
    net.connect(sw.id, peer.id, { aIface: 'p1', bIface: 'eth0' });
    const cli = new IosCliSession(sw);
    command(cli, 'enable', 'conf t', 'interface p1', 'switchport port-security');
    const security = sw.getPortSecurity('p1');
    security.learnedMacs.push(peer.getInterface('eth0')!.mac);
    command(cli, 'no shutdown');
    expect(security.learnedMacs).toHaveLength(1);
    security.errDisabled = true;
    expect(command(cli, 'do show ip interface brief')).toMatch(/p1\s+unassigned\s+up\s+down\s+err-disabled/);
    command(cli, 'shutdown', 'no shutdown');
    expect(security.errDisabled).toBe(false);
    expect(sw.getInterface('p1')?.operationalUp).toBe(true);
  });
});
