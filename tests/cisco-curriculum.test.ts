import { describe, expect, it } from 'vitest';
import { Host, IpDevice, Network, SwitchDevice, parseIp } from '../src/engine';
import { createCliSession } from '../src/commands';
import {
  ALL_LABS,
  BEGINNER_LABS,
  CAPSTONE_LABS,
  COURSE_MODULES,
  buildLabNetwork,
  gradeLab,
} from '../src/labs';

const ip = (s: string) => parseIp(s)!;

function runCli(dev: IpDevice | SwitchDevice, net: Network, lines: string[]): void {
  const cli = createCliSession(dev);
  for (const line of lines) {
    cli.exec(line, { write: () => {} }, () => {});
    net.scheduler.advanceTo(net.scheduler.now + 2_000);
  }
}

describe('Cisco-Style Beginner-to-Mastery Curriculum Expansion (M0 & M7)', () => {
  it('keeps the beginner and capstone modules alongside the optional advanced track', () => {
    expect(COURSE_MODULES.length).toBe(9);
    expect(COURSE_MODULES[0].id).toBe('MOD-0');
    expect(COURSE_MODULES[7].id).toBe('MOD-7');
    expect(COURSE_MODULES[8].lessons[0].labId).toBe('L23');
    expect(ALL_LABS.length).toBe(27);
    expect(BEGINNER_LABS.map((l) => l.id)).toEqual(['B01', 'B02', 'B03', 'B04']);
    expect(CAPSTONE_LABS.map((l) => l.id)).toEqual(['L21', 'L22']);

    for (const lesson of [...COURSE_MODULES[0].lessons, ...COURSE_MODULES[7].lessons]) {
      expect(Boolean(lesson.analogy && lesson.analogy.length > 10)).toBe(true);
      expect(Boolean(lesson.tryItSteps && lesson.tryItSteps.length >= 3)).toBe(true);
    }
  });

  it('grades beginner Module 0 labs (B01–B04) from initial FAIL to solved PASS', () => {
    // B01: First Cable & Ping
    {
      const { lab, network } = buildLabNetwork('B01');
      expect(gradeLab(network, lab).allPassed).toBe(false);
      network.connect('PC1', 'PC2', { aIface: 'eth0', bIface: 'eth0' });
      (network.devices.get('PC1') as Host).setIp('eth0', ip('192.168.1.1'), 24);
      (network.devices.get('PC2') as Host).setIp('eth0', ip('192.168.1.2'), 24);
      expect(gradeLab(network, lab).allPassed).toBe(true);
    }

    // B02: OSI Path & Default Gateway
    {
      const { lab, network } = buildLabNetwork('B02');
      expect(gradeLab(network, lab).allPassed).toBe(false);
      (network.devices.get('H1') as Host).addRoute(0, 0, ip('192.168.10.1'));
      expect(gradeLab(network, lab).allPassed).toBe(true);
    }

    // B03: IPv4 /26 Subnetting Practice
    {
      const { lab, network } = buildLabNetwork('B03');
      expect(gradeLab(network, lab).allPassed).toBe(false);
      const h1 = network.devices.get('H1') as Host;
      const h2 = network.devices.get('H2') as Host;
      h1.setIp('eth0', ip('192.168.50.10'), 26);
      h1.addRoute(0, 0, ip('192.168.50.1'));
      h2.setIp('eth0', ip('192.168.50.70'), 26);
      h2.addRoute(0, 0, ip('192.168.50.65'));
      expect(gradeLab(network, lab).allPassed).toBe(true);
    }

    // B04: Cisco IOS CLI Modes & no shutdown
    {
      const { lab, network } = buildLabNetwork('B04');
      expect(gradeLab(network, lab).allPassed).toBe(false);
      const r1 = network.devices.get('R1') as IpDevice;
      runCli(r1, network, [
        'enable',
        'configure terminal',
        'interface g0/1',
        'ip address 10.1.2.1 255.255.255.0',
        'no shutdown',
        'end',
      ]);
      expect(gradeLab(network, lab).results.filter((c) => !c.pass)).toEqual([]);
      expect(gradeLab(network, lab).allPassed).toBe(true);
    }
  });

  it('grades Capstone Module 7 labs (L21–L22) from initial FAIL to solved PASS', () => {
    // L21: Small Office Hybrid LAN (Wi-Fi + Wired + DNS + HTTP)
    {
      const { lab, network } = buildLabNetwork('L21');
      expect(gradeLab(network, lab).allPassed).toBe(false);
      const laptop = network.devices.get('LAPTOP1') as Host;
      const pc1 = network.devices.get('PC1') as Host;
      const r1 = network.devices.get('R1') as IpDevice;
      runCli(laptop, network, ['wifi connect OFFICE-WiFi office2026']);
      runCli(r1, network, ['enable', 'conf t', 'interface g0/1', 'no shutdown', 'end']);
      pc1.addRoute(0, 0, ip('192.168.10.1'));
      expect(gradeLab(network, lab).results.filter((c) => !c.pass)).toEqual([]);
      expect(gradeLab(network, lab).allPassed).toBe(true);
    }

    // L22: Branch Office Full-Stack Troubleshooting (VLAN + ACL + Overload NAT)
    {
      const { lab, network } = buildLabNetwork('L22');
      expect(gradeLab(network, lab).allPassed).toBe(false);
      const s1 = network.devices.get('S1') as SwitchDevice;
      const fw = network.devices.get('FW1') as IpDevice;
      runCli(s1, network, ['enable', 'conf t', 'interface p1', 'switchport access vlan 10', 'end']);
      runCli(fw, network, [
        'enable',
        'conf t',
        'no access-list 1',
        'ip nat inside source overload g0/1 192.168.10.0/24',
        'end',
      ]);
      expect(gradeLab(network, lab).results.filter((c) => !c.pass)).toEqual([]);
      expect(gradeLab(network, lab).allPassed).toBe(true);
    }
  });
});
