import { describe, expect, it } from 'vitest';
import {
  ApDevice,
  IpDevice,
  Network,
  SwitchDevice,
  createDevice,
  parseIp,
  serializeNetwork,
} from '../src/engine';
import { HostCliSession, IosCliSession } from '../src/commands';
import {
  ALL_LABS,
  COURSE_MODULES,
  buildBaseTopology,
  buildLabNetwork,
  customLabProgressKey,
  findNextUnfinishedLesson,
  generateSeededTicket,
  getCustomLabProgress,
  gradeLab,
  labProgressKey,
  normalizeTicketSeed,
  type LabDefinition,
  type LabProgressRecord,
} from '../src/labs';
import {
  exportCustomLabJson,
  exportProjectJson,
  parseCustomLabJson,
  parseImportedJsonText,
  resolveStoredProject,
  validateLabCheckReferences,
} from '../src/storage';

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

describe('KONEK 1.3.0 audit accuracy fixes (M1)', () => {
  it('L06 fails when H3 is disconnected and passes only when VLAN 20 isolation causes the block', () => {
    const { lab, network } = buildLabNetwork('L06');
    const s1 = network.devices.get('S1') as SwitchDevice;
    s1.setAccessVlan('p1', 10);
    s1.setAccessVlan('p2', 10);
    s1.setAccessVlan('p3', 20);

    // Valid connected VLAN 10/20 solution passes all 5 checks
    const validReport = gradeLab(network, lab);
    expect(validReport.allPassed).toBe(true);
    expect(validReport.passedCount).toBe(5);

    // Cheat: physically disconnect H3 from S1:p3 -> must fail the VLAN isolation check
    const h3Port = (network.devices.get('H3') as IpDevice).getInterface('eth0')!;
    const linkId = h3Port.link!.id;
    network.disconnect(linkId);

    const disconnectedReport = gradeLab(network, lab);
    expect(disconnectedReport.allPassed).toBe(false);
    expect(disconnectedReport.results[4].pass).toBe(false);
  });

  it('L12 and L21 reject Open AP association without WPA2 and pass with genuine WPA2 association', () => {
    const l12 = buildLabNetwork('L12');
    const ap1 = l12.network.devices.get('AP1') as ApDevice;
    const h1 = l12.network.devices.get('H1') as IpDevice;
    const h1Cli = new HostCliSession(h1);

    // Cheat: switch AP1 to Open and connect without passphrase
    ap1.wifiSecurity = 'open';
    ap1.wifiPassphrase = '';
    runCli(h1Cli, l12.network, ['wifi connect KONEK-Lab', 'ipconfig /renew']);
    const openReport = gradeLab(l12.network, l12.lab);
    expect(openReport.allPassed).toBe(false);
    expect(openReport.results[0].pass).toBe(false);
    expect(openReport.results[0].detail).toContain('OPEN');

    // Genuine WPA2 fix passes
    ap1.wifiSecurity = 'wpa2';
    ap1.wifiPassphrase = 'konek2026';
    runCli(h1Cli, l12.network, ['wifi connect KONEK-Lab konek2026', 'ipconfig /renew']);
    expect(gradeLab(l12.network, l12.lab).allPassed).toBe(true);

    // L21 also enforces WPA2
    const l21 = buildLabNetwork('L21');
    const l21Ap = l21.network.devices.get('AP1') as ApDevice;
    const l21Laptop = l21.network.devices.get('LAPTOP1') as IpDevice;
    const l21R1 = l21.network.devices.get('R1') as IpDevice;
    l21R1.getInterface('g0/1')!.up = true;
    l21Ap.wifiSecurity = 'open';
    l21Ap.wifiPassphrase = '';
    runCli(new HostCliSession(l21Laptop), l21.network, ['wifi connect OFFICE-WiFi']);
    expect(gradeLab(l21.network, l21.lab).allPassed).toBe(false);
  });

  it('L16, L20, and L22 reject NAT on an unrelated subnet with ISP return routing and pass with real SNAT', () => {
    const { lab, network } = buildLabNetwork('L16');
    const r1 = network.devices.get('R1') as IpDevice;
    const isp = network.devices.get('ISP') as IpDevice;
    const r1Cli = new IosCliSession(r1);
    const ispCli = new IosCliSession(isp);

    // Cheat: NAT unrelated 192.168.99.0/24 + add return route on ISP for 192.168.10.0/24
    runCli(r1Cli, network, ['enable', 'conf t', 'ip nat inside source overload g0/1 192.168.99.0/24', 'end']);
    runCli(ispCli, network, ['enable', 'conf t', 'ip route 192.168.10.0 255.255.255.0 203.0.113.1', 'end']);

    const spoofReport = gradeLab(network, lab);
    expect(spoofReport.allPassed).toBe(false);
    expect(spoofReport.results[0].pass).toBe(false);
    expect(spoofReport.results[0].detail).toContain('0 translations');

    // Genuine fix on R1 (remove ISP backdoor route and NAT 192.168.10.0/24)
    isp.delRoute(ip('192.168.10.0'), 24);
    runCli(r1Cli, network, [
      'enable',
      'conf t',
      'no ip nat inside source overload g0/1',
      'ip nat inside source overload g0/1 192.168.10.0/24',
      'end',
    ]);
    const validReport = gradeLab(network, lab);
    expect(validReport.allPassed).toBe(true);
    expect(validReport.results[0].detail).toContain('192.168.10.10 -> 203.0.113.1');

    // L22 also enforces actual SNAT on FW1:g0/1
    const l22 = buildLabNetwork('L22');
    const s1 = l22.network.devices.get('S1') as SwitchDevice;
    const fw1 = l22.network.devices.get('FW1') as IpDevice;
    const l22Isp = l22.network.devices.get('ISP') as IpDevice;
    s1.setAccessVlan('p1', 10);
    runCli(new IosCliSession(fw1), l22.network, [
      'enable',
      'conf t',
      'no access-list 1',
      'ip nat inside source overload g0/1 192.168.99.0/24',
      'end',
    ]);
    runCli(new IosCliSession(l22Isp), l22.network, [
      'enable',
      'conf t',
      'ip route 192.168.10.0 255.255.255.0 198.51.100.2',
      'end',
    ]);
    expect(gradeLab(l22.network, l22.lab).allPassed).toBe(false);
  });

  it('rejects invalid switch port and missing host references in Teacher Lab Builder and grading', () => {
    const { network } = buildBaseTopology('A');
    const badCustomJson = JSON.stringify({
      schema: 'konek-lab',
      schemaVersion: 1,
      id: 'BAD-REF-1',
      mode: 'learning',
      title: 'Invalid Ref Test',
      objectives: ['Verify check reference validation.'],
      hints: [],
      explanation: 'Should not pass with missing devices or nonexistent switch ports.',
      checks: [
        { check: 'switchPortVlan', device: 'S1', port: 'p99', mode: 'access', accessVlan: 1 },
        { check: 'ping', source: 'H1', destination: 'NO_SUCH_HOST', success: false },
      ],
      project: serializeNetwork(network),
    });

    const parsed = parseCustomLabJson(badCustomJson);
    const refErrors = validateLabCheckReferences(parsed.lab.checks, parsed.network);
    expect(refErrors).toHaveLength(2);

    const report = gradeLab(parsed.network, parsed.lab);
    expect(report.allPassed).toBe(false);
    expect(report.passedCount).toBe(0);
    expect(report.results.every((r) => r.invalidRef === true)).toBe(true);

    // Virtual subinterfaces, SVIs, and unbuilt physical links remain allowed
    const netL3 = buildBaseTopology('B').network;
    createDevice(netL3, 'l3switch', { id: 'L3SW1', name: 'L3SW1' });
    const virtualChecks = validateLabCheckReferences(
      [
        { check: 'subinterface', device: 'R1', port: 'g0/0.10', vlanId: 10, address: '192.168.10.1', prefix: 24 },
        { check: 'interfaceUp', device: 'R1', port: 'g0/0.10' },
        { check: 'sviIPv4', device: 'L3SW1', vlanId: 10, address: '192.168.10.1', prefix: 24 },
        {
          check: 'linkPresent',
          link: { id: 'H1:eth0-R1:g0/0', a: { device: 'H1', port: 'eth0' }, b: { device: 'R1', port: 'g0/0' } },
        },
      ],
      netL3,
    );
    expect(virtualChecks).toHaveLength(0);
  });

  it('surfaces isolated probe evidence for L16 NAT and L12 Wi-Fi/DHCP without mutating live state or allowing background trace spoofing', () => {
    const l16 = buildLabNetwork('L16');
    const r1 = l16.network.devices.get('R1') as IpDevice;
    const h1 = l16.network.devices.get('H1') as IpDevice;
    const isp = l16.network.devices.get('ISP') as IpDevice;
    runCli(new IosCliSession(r1), l16.network, [
      'enable',
      'conf t',
      'ip nat inside source overload g0/1 192.168.99.0/24',
      'end',
    ]);
    runCli(new IosCliSession(isp), l16.network, [
      'enable',
      'conf t',
      'ip route 192.168.10.0 255.255.255.0 203.0.113.1',
      'end',
    ]);
    // Inject busy background nat-snat entry on live traceLog — must NOT spoof isolated Check lab probe
    l16.network.emitTrace({
      deviceId: 'R1',
      deviceName: 'R1',
      iface: 'g0/1',
      protocol: 'nat',
      action: 'nat-snat',
      srcIp: '192.168.10.10',
      dstIp: '198.51.100.50',
      reason: 'NAT/PAT translated 192.168.10.10 -> 203.0.113.1 on g0/1',
    });
    expect(gradeLab(l16.network, l16.lab).results[0].pass).toBe(false);

    // Real NAT fix -> evidence lists original source, translated WAN IP, and egress port, while live trace/ARP remain intact
    isp.delRoute(ip('192.168.10.0'), 24);
    runCli(new IosCliSession(r1), l16.network, [
      'enable',
      'conf t',
      'no ip nat inside source overload g0/1',
      'ip nat inside source overload g0/1 192.168.10.0/24',
      'end',
    ]);
    const traceCountBefore = l16.network.traceLog.length;
    const arpSizeBefore = h1.arpTable.size;
    const l16Report = gradeLab(l16.network, l16.lab);
    expect(l16Report.allPassed).toBe(true);
    expect(l16Report.results[0].evidence?.join(' ')).toContain('192.168.10.10');
    expect(l16Report.results[0].evidence?.join(' ')).toContain('203.0.113.1');
    expect(l16Report.results[0].evidence?.join(' ')).toContain('R1:g0/1');
    expect(l16.network.traceLog.length).toBe(traceCountBefore);
    expect(h1.arpTable.size).toBe(arpSizeBefore);

    // L12 evidence lists WPA2 and SRV1 DHCP lease server
    const l12 = buildLabNetwork('L12');
    const l12H1 = l12.network.devices.get('H1') as IpDevice;
    runCli(new HostCliSession(l12H1), l12.network, ['wifi connect KONEK-Lab konek2026', 'ipconfig /renew']);
    const l12Report = gradeLab(l12.network, l12.lab);
    expect(l12Report.allPassed).toBe(true);
    expect(l12Report.results[0].evidence?.join(' ')).toContain('WPA2');
    expect(l12Report.results[1].evidence?.join(' ')).toContain('SRV1');
  });

  it('generates deterministic L23 seeded tickets and preserves offline save/reopen/reset round trips', () => {
    const a1 = generateSeededTicket(42);
    const a2 = generateSeededTicket(42);
    expect(a1.seed).toBe(42);
    expect(a1.affectedPc).toBe(a2.affectedPc);
    expect(a1.wrongGateway).toBe(a2.wrongGateway);
    expect(JSON.stringify(a1.lab.customSave)).toBe(JSON.stringify(a2.lab.customSave));

    // Across seeds 1..20 both PC1 and PC2 are exercised
    const affectedSet = new Set(Array.from({ length: 20 }, (_, i) => generateSeededTicket(i + 1).affectedPc));
    expect(affectedSet.has('PC1')).toBe(true);
    expect(affectedSet.has('PC2')).toBe(true);

    // Starts broken (2 comparison paths pass, affectedPc -> SRV1 fails)
    const initialReport = gradeLab(a1.network, a1.lab);
    expect(initialReport.allPassed).toBe(false);
    expect(initialReport.passedCount).toBe(2);
    expect(initialReport.results[0].pass).toBe(true);
    expect(initialReport.results[1].pass).toBe(true);
    expect(initialReport.results[2].pass).toBe(false);

    // Repair affectedPc gateway to 192.168.1.1 -> passes 3/3
    const affectedDev = a1.network.devices.get(a1.affectedPc) as IpDevice;
    affectedDev.delRoute(0, 0);
    affectedDev.addRoute(0, 0, ip('192.168.1.1'));
    expect(gradeLab(a1.network, a1.lab).allPassed).toBe(true);

    // Offline save -> reopen -> reset with embedded exercise
    const savedSave = serializeNetwork(a1.network, a1.positions);
    const resolvedEmbedded = resolveStoredProject(
      {
        id: 'proj-ticket-42',
        name: a1.lab.title,
        mode: 'troubleshooting',
        labId: a1.lab.id,
        exercise: a1.lab,
        updatedAt: Date.now(),
        save: savedSave,
      },
      [],
    );
    expect(resolvedEmbedded.status).toBe('ok');
    if (resolvedEmbedded.status === 'ok') {
      expect(gradeLab(resolvedEmbedded.network, resolvedEmbedded.lab!).allPassed).toBe(true);
      // Reset via customSave restores the original seeded fault
      const resetTicket = generateSeededTicket(resolvedEmbedded.lab!.seed);
      expect(JSON.stringify(resolvedEmbedded.lab!.customSave)).toBe(JSON.stringify(resetTicket.lab.customSave));
    }

    // Legacy/ID-only fallback via TICKET-L23-<seed>
    const resolvedById = resolveStoredProject(
      {
        id: 'proj-ticket-42-id',
        name: a1.lab.title,
        mode: 'troubleshooting',
        labId: 'TICKET-L23-42',
        updatedAt: Date.now(),
        save: savedSave,
      },
      [],
    );
    expect(resolvedById.status).toBe('ok');
    if (resolvedById.status === 'ok') {
      expect(resolvedById.lab?.id).toBe('TICKET-L23-42');
      expect(gradeLab(resolvedById.network, resolvedById.lab!).allPassed).toBe(true);
    }
  });

  it('isolates teacher/custom lab progress from built-in lessons even when IDs collide', () => {
    const builtInB01 = buildLabNetwork('B01').lab;
    const { network, positions } = buildBaseTopology('A');
    const customJson = JSON.stringify({
      schema: 'konek-lab',
      schemaVersion: 1,
      id: 'B01',
      mode: 'learning',
      title: 'Teacher Lab Sharing B01 ID',
      objectives: ['Complete custom task without unlocking built-in B01.'],
      hints: [],
      explanation: 'Custom lab progress uses the custom: prefix.',
      checks: [{ check: 'ping', source: 'H1', destination: 'H2', success: true }],
      project: serializeNetwork(network, positions),
    });
    const parsedCustom = parseCustomLabJson(customJson);

    expect(labProgressKey(builtInB01)).toBe('B01');
    expect(labProgressKey(parsedCustom.lab)).toBe('custom:B01');
    expect(customLabProgressKey('B01')).toBe('custom:B01');
    expect(labProgressKey({ id: 'OUTAGE-1', isCustom: false })).toBeNull();
    expect(labProgressKey({ id: 'TICKET-L23-42', isCustom: false })).toBeNull();

    // Passing custom B01 must NOT mark built-in B01 done or advance Home past B01
    const progressWithCustomB01: Record<string, LabProgressRecord> = {
      'custom:B01': {
        labId: 'custom:B01',
        completed: true,
        completedAt: 1000,
        passedChecks: 1,
        totalChecks: 1,
      },
    };
    expect(findNextUnfinishedLesson(COURSE_MODULES, progressWithCustomB01, 'all')?.labId).toBe('B01');
    expect(getCustomLabProgress(progressWithCustomB01, 'B01')?.completed).toBe(true);

    // Passing built-in B01 must NOT bleed into custom B01, while legacy non-colliding custom progress still resolves
    const progressWithBuiltInAndLegacy: Record<string, LabProgressRecord> = {
      B01: {
        labId: 'B01',
        completed: true,
        completedAt: 1000,
        passedChecks: 1,
        totalChecks: 1,
      },
      'CUST-LEGACY-1': {
        labId: 'CUST-LEGACY-1',
        completed: true,
        completedAt: 1000,
        passedChecks: 1,
        totalChecks: 1,
      },
    };
    expect(getCustomLabProgress(progressWithBuiltInAndLegacy, 'B01')).toBeUndefined();
    expect(getCustomLabProgress(progressWithBuiltInAndLegacy, 'CUST-LEGACY-1')?.completed).toBe(true);

    // Saved built-in B01 project without snapshot still resolves to built-in B01 when a custom B01 exists
    const b01Built = buildLabNetwork('B01');
    const resolvedBuiltIn = resolveStoredProject(
      {
        id: 'proj-builtin-b01',
        name: 'Built-in B01',
        mode: 'learning',
        labId: 'B01',
        updatedAt: Date.now(),
        save: serializeNetwork(b01Built.network, b01Built.positions),
      },
      [parsedCustom.file],
    );
    expect(resolvedBuiltIn.status).toBe('ok');
    if (resolvedBuiltIn.status === 'ok') {
      expect(resolvedBuiltIn.lab?.id).toBe(ALL_LABS[0].id);
      expect(resolvedBuiltIn.lab?.isCustom).toBeFalsy();
    }
  });

  it('requires structured SNAT trace match for HTTP traffic (rejecting DNS-only SNAT and WAN IP prefix collisions)', () => {
    // 1) Hostname HTTP NAT check: DNS UDP/53 traverses NAT on R1:g0/1, while HTTP resolves to local H2 (no HTTP NAT!)
    const { lab: l16Lab, network: l16Net } = buildLabNetwork('L16');
    const h1 = l16Net.devices.get('H1') as IpDevice;
    const srv1 = l16Net.devices.get('SRV1') as IpDevice;
    const r1 = l16Net.devices.get('R1') as IpDevice;

    const existingLink = h1.getInterface('eth0')?.link;
    if (existingLink) l16Net.disconnect(existingLink.id);
    createDevice(l16Net, 'switch', { id: 'S1', name: 'S1' });
    const h2 = createDevice(l16Net, 'host', { id: 'H2', name: 'H2' }) as IpDevice;
    h2.setIp('eth0', ip('192.168.10.20'), 24);
    h2.addRoute(0, 0, ip('192.168.10.1'));
    l16Net.connect('H1', 'S1', { aIface: 'eth0', bIface: 'p1' });
    l16Net.connect('H2', 'S1', { aIface: 'eth0', bIface: 'p2' });
    l16Net.connect('S1', 'R1', { aIface: 'p3', bIface: 'g0/0' });
    h2.httpServer = { enabled: true, port: 80, body: 'local web server' };

    // Configure DNS server on SRV1 (behind NAT) resolving local.example -> 192.168.10.20
    srv1.dnsServer = {
      enabled: true,
      records: new Map([['local.example', ip('192.168.10.20')]]),
    };
    h1.nameserver = ip('198.51.100.50');
    runCli(new IosCliSession(r1), l16Net, ['enable', 'conf t', 'ip nat inside source overload g0/1 192.168.10.0/24', 'end']);

    const dnsOnlyNatLab: LabDefinition = {
      ...l16Lab,
      id: 'NAT-DNS-SPLIT',
      checks: [
        {
          check: 'natEnabled',
          device: 'R1',
          outIface: 'g0/1',
          source: 'H1',
          url: 'http://local.example/',
          expectedTranslatedIp: '203.0.113.1',
        },
      ],
    };
    const dnsSplitReport = gradeLab(l16Net, dnsOnlyNatLab);
    expect(dnsSplitReport.allPassed).toBe(false);
    expect(dnsSplitReport.results[0].detail).toContain('without NAT translation');

    // 2) WAN IP prefix collision: 203.0.113.10 must NOT match expectedTranslatedIp 203.0.113.1
    const prefixCase = buildLabNetwork('L16');
    const prefixR1 = prefixCase.network.devices.get('R1') as IpDevice;
    const prefixIsp = prefixCase.network.devices.get('ISP') as IpDevice;
    prefixR1.setIp('g0/1', ip('203.0.113.10'), 24);
    prefixR1.delRoute(0, 0);
    prefixR1.addRoute(0, 0, ip('203.0.113.254'));
    prefixIsp.setIp('g0/0', ip('203.0.113.254'), 24);
    runCli(new IosCliSession(prefixR1), prefixCase.network, [
      'enable',
      'conf t',
      'ip nat inside source overload g0/1 192.168.10.0/24',
      'end',
    ]);
    const prefixLab: LabDefinition = {
      ...prefixCase.lab,
      id: 'NAT-PREFIX-COLLISION',
      checks: [
        {
          check: 'natEnabled',
          device: 'R1',
          outIface: 'g0/1',
          source: 'H1',
          url: 'http://198.51.100.50/',
          expectedTranslatedIp: '203.0.113.1',
        },
      ],
    };
    const prefixReport = gradeLab(prefixCase.network, prefixLab);
    expect(prefixReport.allPassed).toBe(false);
    expect(prefixReport.results[0].detail).toContain('0 translations');

    // 3) L20 rejects unrelated-subnet NAT + ISP backdoor route, and passes with real SNAT + ipv6 unicast-routing
    const l20 = buildLabNetwork('L20');
    const l20R1 = l20.network.devices.get('R1') as IpDevice;
    const l20Isp = l20.network.devices.get('ISP') as IpDevice;
    runCli(new IosCliSession(l20R1), l20.network, [
      'enable',
      'conf t',
      'ipv6 unicast-routing',
      'ip nat inside source overload g0/1 192.168.99.0/24',
      'end',
    ]);
    runCli(new IosCliSession(l20Isp), l20.network, [
      'enable',
      'conf t',
      'ip route 192.168.10.0 255.255.255.0 203.0.113.1',
      'end',
    ]);
    const l20Spoof = gradeLab(l20.network, l20.lab);
    expect(l20Spoof.allPassed).toBe(false);
    expect(l20Spoof.results[0].pass).toBe(false);

    l20Isp.delRoute(ip('192.168.10.0'), 24);
    runCli(new IosCliSession(l20R1), l20.network, [
      'enable',
      'conf t',
      'no ip nat inside source overload g0/1',
      'ip nat inside source overload g0/1 192.168.10.0/24',
      'end',
    ]);
    const l20Pass = gradeLab(l20.network, l20.lab);
    expect(l20Pass.allPassed).toBe(true);
    expect(l20Pass.results[0].detail).toContain('192.168.10.10 -> 203.0.113.1 on g0/1');
    const l20H1 = l20.network.devices.get('H1') as IpDevice;
    runCli(new HostCliSession(l20H1), l20.network, ['curl http://198.51.100.50/']);
    expect(
      l20.network.traceLog.some(
        (t) =>
          t.action === 'nat-snat' &&
          t.translatedSrcIp === '203.0.113.1' &&
          t.ipProtocol === 6 &&
          t.dstPort === 80,
      ),
    ).toBe(true);
  });

  it('enforces JSON import size limits before JSON.parse and parses valid project/lab JSON once', () => {
    const oversizedMalformed = `{${'x'.repeat(1_048_577)}`;
    expect(() => parseImportedJsonText(oversizedMalformed)).toThrow(/exceeds .* limit/i);

    const multibyteOversized = 'é'.repeat(600_000); // 600k chars, 1.2M UTF-8 bytes
    expect(() => parseImportedJsonText(multibyteOversized)).toThrow(/exceeds .* limit/i);

    const { network, positions } = buildBaseTopology('A');
    const projectRes = parseImportedJsonText(exportProjectJson(serializeNetwork(network, positions)));
    expect(projectRes.kind).toBe('project');
    expect(projectRes.network.devices.size).toBe(network.devices.size);

    const customRes = parseImportedJsonText(
      exportCustomLabJson({
        schema: 'konek-lab',
        schemaVersion: 1,
        id: 'ROUNDTRIP-1',
        mode: 'learning',
        title: 'Roundtrip Lab',
        objectives: ['Ping H2'],
        hints: [],
        explanation: 'Verified',
        checks: [{ check: 'ping', source: 'H1', destination: 'H2', success: true }],
        project: serializeNetwork(network, positions),
      }),
    );
    expect(customRes.kind).toBe('custom-lab');
    if (customRes.kind === 'custom-lab') {
      expect(customRes.lab.isCustom).toBe(true);
    }
  });

  it('handles ticket seed edge values and invalidRef guards for ipInRange and ping6', () => {
    const sZero = normalizeTicketSeed(0);
    const sNeg = normalizeTicketSeed(-5);
    const sStr = normalizeTicketSeed('class-A');
    for (const s of [sZero, sNeg, sStr]) {
      expect(Number.isInteger(s)).toBe(true);
      expect(s).toBeGreaterThanOrEqual(1);
      expect(s).toBeLessThanOrEqual(999_999);
    }
    expect(normalizeTicketSeed('class-A')).toBe(sStr);

    const { network } = buildBaseTopology('A');
    const edgeLab: LabDefinition = {
      id: 'INVALID-REF-EDGE',
      mode: 'learning',
      base: 'CUSTOM',
      title: 'Edge invalidRef checks',
      objectives: ['Check missing refs'],
      hints: [],
      explanation: 'Invalid refs must set invalidRef',
      checks: [
        { check: 'ipInRange', device: 'NO_DEV', port: 'eth0', start: '192.168.1.10', end: '192.168.1.20', prefix: 24 },
        { check: 'ipInRange', device: 'H1', port: 'eth99', start: '192.168.1.10', end: '192.168.1.20', prefix: 24 },
        { check: 'ping6', source: 'H1', destination: 'H2', success: false },
      ],
    };
    const report = gradeLab(network, edgeLab);
    expect(report.allPassed).toBe(false);
    expect(report.results.every((r) => r.invalidRef === true)).toBe(true);
  });
});
