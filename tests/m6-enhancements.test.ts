import { describe, expect, it } from 'vitest';
import {
  Host,
  IpDevice,
  Network,
  SwitchDevice,
  createDevice,
  parseAndRestoreProject,
  parseIp,
  serializeNetwork,
  type IcmpEvent,
} from '../src/engine';
import { IosCliSession } from '../src/commands';
import { buildLabNetwork, gradeLab, type CustomLabFile } from '../src/labs';
import { exportCustomLabJson, parseCustomLabJson } from '../src/storage';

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

describe('M6 Enhancements: Port Security, L18–L20 & Custom Lab Checks', () => {
  it('enforces switch port-security restrict and shutdown modes + no shutdown recovery + JSON restore', () => {
    const net = new Network();
    const h1 = createDevice(net, 'host', { id: 'H1', name: 'H1' }) as Host;
    const h2 = createDevice(net, 'host', { id: 'H2', name: 'H2' }) as Host;
    const s1 = createDevice(net, 'switch', { id: 'S1', name: 'S1' }) as SwitchDevice;
    const s2 = createDevice(net, 'switch', { id: 'S2', name: 'S2' }) as SwitchDevice;
    const srv = createDevice(net, 'host', { id: 'SRV', name: 'SRV' }) as Host;

    // H1 and H2 sit behind S2 uplinked into secured port S1:p1 (max 1 MAC)
    net.connect(h1.id, s2.id, { aIface: 'eth0', bIface: 'p1' });
    net.connect(h2.id, s2.id, { aIface: 'eth0', bIface: 'p2' });
    net.connect(s2.id, s1.id, { aIface: 'p3', bIface: 'p1' });
    net.connect(s1.id, srv.id, { aIface: 'p2', bIface: 'eth0' });

    h1.setIp('eth0', ip('192.168.10.10'), 24);
    h2.setIp('eth0', ip('192.168.10.20'), 24);
    srv.setIp('eth0', ip('192.168.10.50'), 24);

    const cli = new IosCliSession(s1);
    runCli(cli, net, [
      'enable',
      'conf t',
      'interface p1',
      'switchport port-security',
      'switchport port-security maximum 1',
      'switchport port-security violation restrict',
      'end',
    ]);

    // First MAC (H1) is learned and allowed
    expect(pingOnce(net, h1, ip('192.168.10.50'))).toBe(true);
    // Second MAC (H2) violates restrict policy -> dropped while p1 stays up for H1
    expect(pingOnce(net, h2, ip('192.168.10.50'))).toBe(false);
    expect(s1.getPortSecurity('p1').violationCount).toBeGreaterThanOrEqual(1);
    expect(s1.getInterface('p1')!.up).toBe(true);
    expect(pingOnce(net, h1, ip('192.168.10.50'))).toBe(true);

    // Switch violation mode to shutdown -> rogue MAC H2 err-disables p1
    runCli(cli, net, [
      'conf t',
      'interface p1',
      'switchport port-security violation shutdown',
      'end',
    ]);
    expect(pingOnce(net, h2, ip('192.168.10.50'))).toBe(false);
    expect(s1.getPortSecurity('p1').errDisabled).toBe(true);
    expect(s1.getInterface('p1')!.up).toBe(true);
    expect(s1.getInterface('p1')!.operationalUp).toBe(false);

    const showOut = runCli(cli, net, ['show port-security']);
    expect(showOut).toContain('p1');
    expect(showOut).toContain('err-disabled');

    // Recover via no shutdown
    runCli(cli, net, ['conf t', 'interface p1', 'no shutdown', 'end']);
    expect(s1.getPortSecurity('p1').errDisabled).toBe(false);
    expect(s1.getInterface('p1')!.up).toBe(true);

    // Serialization preserves port-security policy
    const raw = JSON.stringify(serializeNetwork(net, {}));
    const restored = parseAndRestoreProject(raw);
    const rs1 = restored.network.devices.get('S1') as SwitchDevice;
    expect(rs1.getPortSecurity('p1').enabled).toBe(true);
    expect(rs1.getPortSecurity('p1').maxMacs).toBe(1);
  });

  it('grades Module 6 labs L18, L19, and L20 cleanly from broken/incomplete to passing', () => {
    // L18: Switch Port Security
    {
      const { lab, network } = buildLabNetwork('L18');
      expect(gradeLab(network, lab).allPassed).toBe(false);
      const s1 = network.devices.get('S1') as SwitchDevice;
      s1.enablePortSecurity('p1', true);
      s1.setPortSecurityMax('p1', 1);
      s1.setPortSecurityViolation('p1', 'restrict');
      expect(gradeLab(network, lab).allPassed).toBe(true);
    }

    // L19: Troubleshoot OSPF + Firewall TCP port 80
    {
      const { lab, network } = buildLabNetwork('L19');
      expect(gradeLab(network, lab).allPassed).toBe(false);
      const r1 = network.devices.get('R1') as IpDevice;
      const fw1 = network.devices.get('FW1') as IpDevice;
      r1.enableOspf(true, 0);
      // Ping passes after OSPF, but TCP/80 ACL still fails L19 HTTP check
      expect(gradeLab(network, lab).allPassed).toBe(false);
      const aclRule = fw1.fw.filter.forward.rules[0];
      expect(aclRule).toBeDefined();
      fw1.fw.deleteHandle(aclRule.handle);
      expect(gradeLab(network, lab).allPassed).toBe(true);
    }

    // L20: Troubleshoot Dual-Stack Edge NAT & IPv6 Forwarding
    {
      const { lab, network } = buildLabNetwork('L20');
      expect(gradeLab(network, lab).allPassed).toBe(false);
      const r1 = network.devices.get('R1') as IpDevice;
      r1.enableNatOverload('g0/1', { addr: ip('192.168.10.0'), prefix: 24 });
      r1.ipv6UnicastRouting = true;
      expect(gradeLab(network, lab).allPassed).toBe(true);
    }
  });

  it('validates konek-lab v1 portSecurity custom checks', () => {
    const { network } = buildLabNetwork('L18');
    const s1 = network.devices.get('S1') as SwitchDevice;
    s1.enablePortSecurity('p1', true);
    s1.setPortSecurityMax('p1', 2);
    const file: CustomLabFile = {
      schema: 'konek-lab',
      schemaVersion: 1,
      id: 'CUST-PSEC',
      mode: 'learning',
      title: 'Port Security Custom Check',
      objectives: ['Secure p1 with max 2 MACs'],
      hints: [],
      explanation: 'Validates custom portSecurity schema rule',
      checks: [{ check: 'portSecurity', device: 'S1', port: 'p1', maxMacs: 2 }],
      project: serializeNetwork(network, {}),
    };
    const parsed = parseCustomLabJson(exportCustomLabJson(file));
    expect(gradeLab(parsed.network, parsed.lab).allPassed).toBe(true);
  });
});
