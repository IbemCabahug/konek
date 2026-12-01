import { describe, expect, it } from 'vitest';
import {
  IpDevice,
  Network,
  SwitchDevice,
  parseAndRestoreProject,
  parseIp,
  serializeNetwork,
  type IcmpEvent,
} from '../src/engine';
import { IosCliSession } from '../src/commands';
import { ALL_LABS, buildBaseTopology, buildLabNetwork, gradeLab } from '../src/labs';

const ip = (s: string) => parseIp(s)!;

function runCli(cli: IosCliSession, lines: string[]): string {
  let out = '';
  for (const line of lines) {
    cli.exec(line, { write: (s) => (out += s) }, () => {});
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

describe('M3 Slice 3B: Spanning Tree Protocol (STP)', () => {
  it('converges a 3-switch triangle, blocks redundant loop port, and recovers on link failure', () => {
    const { network } = buildBaseTopology('STP_RING');
    const s1 = network.devices.get('S1') as SwitchDevice;
    const s2 = network.devices.get('S2') as SwitchDevice;
    const s3 = network.devices.get('S3') as SwitchDevice;
    const h1 = network.devices.get('H1') as IpDevice;

    // Lower S1 priority so S1 is deterministic Root Bridge
    expect(s1.setStpPriority(4096)).toBeNull();
    network.scheduler.advanceTo(10_000);

    expect(s1.getStpSummary().isRoot).toBe(true);
    expect(s2.getStpSummary().rootPriority).toBe(4096);
    expect(s3.getStpSummary().rootPriority).toBe(4096);

    // At least one alternate blocking port prevents broadcast storms on S2<->S3
    const blockedCount = [s1, s2, s3]
      .flatMap((sw) => sw.getStpSummary().ports)
      .filter((p) => p.role === 'alternate' && p.state === 'blocking').length;
    expect(blockedCount).toBe(1);

    // Ping succeeds with zero scheduler overflow
    expect(pingOnce(network, h1, ip('192.168.10.20'))).toBe(true);
    expect(network.traceLog.some((t) => t.action === 'sim-limit')).toBe(false);

    // Break direct S3<->S1 link -> blocked alternate port transitions to forwarding and recovers H1<->H2
    network.disconnect('S3:p2-S1:p2');
    network.scheduler.advanceTo(network.scheduler.now + 10_000);

    const blockedAfter = [s1, s2, s3]
      .flatMap((sw) => sw.getStpSummary().ports)
      .filter((p) => p.role === 'alternate' && p.state === 'blocking').length;
    expect(blockedAfter).toBe(0);
    expect(pingOnce(network, h1, ip('192.168.10.20'))).toBe(true);
  });

  it('supports STP CLI commands, loop rejection when disabling STP in a ring, and JSON serialization', () => {
    const { network, positions } = buildBaseTopology('STP_RING');
    const s1 = network.devices.get('S1') as SwitchDevice;
    const s1Cli = new IosCliSession(s1);

    const badDisable = runCli(s1Cli, ['enable', 'configure terminal', 'no spanning-tree']);
    expect(badDisable).toContain('active L2 loop');
    expect(s1.stpEnabled).toBe(true);

    const badPrio = runCli(s1Cli, ['spanning-tree priority 5000']);
    expect(badPrio).toContain('multiple of 4096');
    expect(s1.stpPriority).toBe(32768);

    expect(runCli(s1Cli, ['spanning-tree priority 4096', 'end'])).toBe('');
    network.scheduler.advanceTo(10_000);

    const stpOut = runCli(s1Cli, ['show spanning-tree']);
    expect(stpOut).toContain('This bridge is the root');
    expect(stpOut).toContain('Priority 4096');
    const runCfg = runCli(s1Cli, ['show running-config']);
    expect(runCfg).toContain('spanning-tree mode stp');
    expect(runCfg).toContain('spanning-tree priority 4096');

    // Serialize and restore triangle STP topology cleanly without throwing cycle error
    const json = JSON.stringify(serializeNetwork(network, positions));
    const restored = parseAndRestoreProject(json).network;
    restored.scheduler.advanceTo(10_000);
    const h1 = restored.devices.get('H1') as IpDevice;
    expect(pingOnce(restored, h1, ip('192.168.10.20'))).toBe(true);
  });

  it('grades M3 lab L09 from initial state (S3 root) to pass (S1 root)', () => {
    const { lab, network } = buildLabNetwork('L09');
    expect(gradeLab(network, lab).allPassed).toBe(false);

    const s1 = network.devices.get('S1') as SwitchDevice;
    s1.setStpPriority(4096);
    expect(gradeLab(network, lab).allPassed).toBe(true);
    expect(ALL_LABS.length).toBeGreaterThanOrEqual(9);
  });
});
