import { describe, expect, it } from 'vitest';
import { createCliSession } from '../src/commands';
import { IpDevice, parseIp, restoreNetwork, serializeNetwork, type Network } from '../src/engine';
import { generatePracticeTicket, generateRandomOutage, gradeLab, type PracticeTicket } from '../src/labs';
import { resolveStoredProject } from '../src/storage';

function runCommands(network: Network, device: string, ...commands: string[]): void {
  const cli = createCliSession(network.devices.get(device)!);
  for (const command of commands) {
    let output = '';
    let done = false;
    cli.exec(command, { write: (line) => { output += line; } }, () => { done = true; });
    network.scheduler.advanceTo(network.now + 10_000);
    expect(done, command).toBe(true);
    expect(output, command).not.toMatch(/(^|\n)%/);
  }
}

function repairTicket(ticket: PracticeTicket): void {
  const { network, affectedPc, fault } = ticket;
  const pc = network.devices.get(affectedPc) as IpDevice;
  if (fault === 'gateway') {
    pc.delRoute(0, 0);
    expect(pc.addRoute(0, 0, parseIp('192.168.1.1')!)).toBeNull();
  } else if (fault === 'prefix') {
    expect(pc.setIp('eth0', pc.getInterface('eth0')!.ip!.addr, 24)).toBeNull();
  } else {
    network.connect(affectedPc, 'S1', { aIface: 'eth0', bIface: affectedPc === 'PC1' ? 'p1' : 'p2' });
  }
}

describe('Practice troubleshooting', () => {
  it.each([
    [0, 'R1', ['enable', 'conf t', 'interface g0/1', 'no shutdown']],
    [2, 'R2', ['enable', 'conf t', 'ip route 192.168.10.0 255.255.255.0 10.0.0.1']],
    [3, 'LAPTOP1', ['wifi connect OFFICE-WiFi office2026']],
    [4, 'FW1', ['enable', 'conf t', 'no access-list 1']],
    [5, 'S1', ['enable', 'conf t', 'interface p2', 'switchport access vlan 1']],
  ] as const)('accepts the final hint commands for random outage %i', (index, device, commands) => {
    const { lab, network } = generateRandomOutage(index);
    expect(gradeLab(network, lab).allPassed).toBe(false);
    expect(lab.hints.at(-1)).toContain(commands[commands.length - 1]);
    runCommands(network, device, ...commands);
    expect(gradeLab(network, lab).allPassed).toBe(true);
  });

  it('shows an increasingly specific set of hints for all six outages', () => {
    const repairs = ['no shutdown', '192.168.10.1', '10.0.0.1', 'office2026', 'no access-list 1', 'switchport access vlan 1'];
    for (let index = 0; index < repairs.length; index++) {
      const { lab } = generateRandomOutage(index);
      expect(lab.hints).toHaveLength(3);
      expect([lab.title, ...lab.objectives, ...lab.hints.slice(0, -1)].join(' ')).not.toContain(repairs[index]);
      expect(lab.hints.at(-1)).toContain(repairs[index]);
    }
  });

  it('repeats a seed, varies the underlying fault, and detects damage to a previously working path', () => {
    const tickets = new Map<string, PracticeTicket>();
    for (let seed = 1; seed <= 100; seed++) {
      const ticket = generatePracticeTicket(seed);
      tickets.set(`${ticket.affectedPc}-${ticket.fault}`, ticket);
    }
    expect(tickets.size).toBe(6);

    for (const ticket of tickets.values()) {
      const { lab, network, seed, fault, healthyPc } = ticket;
      expect(generatePracticeTicket(seed).lab.customSave).toEqual(lab.customSave);
      expect(gradeLab(network, lab).results.map((result) => result.pass)).toEqual([
        fault !== 'cable', true, false,
      ]);

      repairTicket(ticket);
      expect(gradeLab(network, lab).allPassed).toBe(true);
      (network.devices.get(healthyPc) as IpDevice).delRoute(0, 0);
      expect(gradeLab(network, lab).allPassed).toBe(false);
    }
  });

  it('restores a version 2 ID-only ticket and resets it to the original fault', () => {
    const ticket = Array.from({ length: 20 }, (_, index) => generatePracticeTicket(index + 1))
      .find(({ fault }) => fault === 'prefix')!;
    expect(ticket).toBeDefined();
    repairTicket(ticket);
    const { lab, network, positions } = ticket;
    const reopened = resolveStoredProject({
      id: 'ticket-v2',
      name: lab.title,
      mode: 'troubleshooting',
      labId: lab.id,
      updatedAt: 0,
      save: serializeNetwork(network, positions),
    }, []);
    expect(reopened.status).toBe('ok');
    if (reopened.status !== 'ok' || !reopened.lab?.customSave) throw new Error('Missing reset baseline');
    expect(reopened.lab.id).toEqual(lab.id);
    expect(gradeLab(reopened.network, reopened.lab).allPassed).toBe(true);
    expect(reopened.lab.customSave).toEqual(lab.customSave);
    expect(gradeLab(restoreNetwork(reopened.lab.customSave).network, reopened.lab).allPassed).toBe(false);
  });
});
