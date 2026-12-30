import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LabOverlay } from '../src/app/LabOverlay';
import { InspectorPanel } from '../src/app/InspectorPanel';
import { LessonNotes } from '../src/app/LessonNotes';
import { computeSubnetInfo } from '../src/app/SubnetDrillModal';
import { createCliSession } from '../src/commands';
import { IpDevice, parseIp } from '../src/engine';
import {
  ALL_LABS, COURSE_MODULES, buildLabNetwork, generateRandomOutage, gradeLab, type LabDefinition, type LabGradeReport,
} from '../src/labs';

function overlay(lab: LabDefinition, report: LabGradeReport, stale = false) {
  return renderToStaticMarkup(
    <LabOverlay lab={lab} report={report} stale={stale} onCheck={() => {}} onReset={() => {}} />,
  );
}

describe('Student-facing course', () => {
  it('names the Ping button consistently and guides clients without leases', () => {
    const {network}=buildLabNetwork('L10');
    const host=network.devices.get('H1') as IpDevice;
    const render=()=>renderToStaticMarkup(<InspectorPanel device={host} onRenameDevice={()=>null}
      onStateChanged={()=>{}} onDisconnectLink={()=>{}} onDeleteDevice={()=>{}}/>);
    expect(render()).not.toContain('Ask for an address again');
    host.dhcpClientPort='eth0';
    expect(render()).toContain('Ask for an address again');
    expect(JSON.stringify([ALL_LABS,COURSE_MODULES])).not.toMatch(/✉ Send|Tap Send|Try Send/);
  });
  it('pairs every exercise with a readable walkthrough and a review after a fresh pass', () => {
    for (const lesson of COURSE_MODULES.flatMap((m) => m.lessons)) {
      const { lab, network } = buildLabNetwork(lesson.labId!);
      const initial = gradeLab(network, lab);
      expect(initial.allPassed, lab.id).toBe(false);
      expect(lab.mode).toBe(lesson.mode);
      expect(lesson.observe.length).toBeGreaterThan(0);
      const notes = renderToStaticMarkup(<LessonNotes lesson={lesson} />);
      expect(notes).not.toMatch(/route add default gw|`/);
      expect(notes).toContain('Terminal commands');
      const { options, correct, explanation } = lesson.checkpoint;
      expect(new Set(options).size).toBe(3);
      expect(options[correct].length).toBeGreaterThan(0);
      expect(explanation.length).toBeGreaterThan(15);
      const passed = { ...initial, allPassed: true, passedCount: initial.totalCount };
      expect(overlay(lab, initial)).not.toContain('Check your understanding');
      expect(overlay(lab, passed, true)).not.toContain('Check your understanding');
      const review = overlay(lab, passed);
      expect(review).toContain('Check your understanding');
      expect(review.match(/aria-pressed="false"/g)).toHaveLength(3);
    }
  });

  it('does not leak configuration answers in a first check or a lesson preview', () => {
    const fixes: Record<string, string> = {
      L02: '192.168.10.20/24', L05: 'no shutdown', L08: 'ip route 192.168.10.0',
      L19: 'router ospf 1', L20: 'ipv6 unicast-routing', L22: 'no access-list 1', L23: '192.168.1.1',
    };
    for (const lesson of COURSE_MODULES.flatMap((m) => m.lessons).filter((l) => l.mode === 'troubleshooting')) {
      const { lab, network } = buildLabNetwork(lesson.labId!);
      const initial = overlay(lab, gradeLab(network, lab));
      const preview = renderToStaticMarkup(<LessonNotes lesson={lesson} />);
      expect(lab.hints).toHaveLength(3);
      expect(lab.hints[2], lab.id).toContain(fixes[lab.id]);
      expect([lesson.title, lesson.summary, preview, initial].join(' '), lab.id).not.toContain(fixes[lab.id]);
      expect(initial).toContain('Show a hint');
      expect(initial).toContain('Ping');
    }
    const { lab, network } = generateRandomOutage(1);
    const report = gradeLab(network, lab);
    expect(overlay(lab, report)).not.toContain('192.168.10.1');
    expect(overlay({ ...lab, isCustom: true }, report)).toContain('192.168.10.1');
    expect(ALL_LABS.filter((l) => l.mode === 'troubleshooting')).toHaveLength(Object.keys(fixes).length);
  });

  it('accepts the verification commands after exiting setup on L16 and L18', () => {
    for (const [id, device, commands, expected] of [
      ['L16', 'R1', ['ip nat inside source overload g0/1 192.168.10.0/24', 'end', 'show ip nat translations'], 'Configured NAT rules'],
      ['L18', 'S1', ['interface p1', 'switchport port-security', 'switchport port-security maximum 1',
        'switchport port-security violation restrict', 'end', 'show port-security'], 'restrict'],
    ] as const) {
      const { lab, network } = buildLabNetwork(id);
      const cli = createCliSession(network.devices.get(device)!);
      let output = '';
      for (const command of ['enable', 'configure terminal', ...commands]) {
        cli.exec(command, { write: (s) => { output += s; } }, () => {});
      }
      expect(output).not.toContain('%');
      expect(output).toContain(expected);
      expect(gradeLab(network, lab).allPassed).toBe(true);
    }
  });

  it('shows the review after repairing the network and keeps teacher labs independent', () => {
    const { lab, network } = buildLabNetwork('L02');
    (network.devices.get('H2') as IpDevice).setIp('eth0', parseIp('192.168.10.20')!, 24);
    const report = gradeLab(network, lab);
    expect(overlay(lab, report)).toContain('Check your understanding');
    expect(overlay({ ...lab, isCustom: true }, report)).not.toContain('Check your understanding');
  });

  it('distinguishes a two-endpoint link and a host route from a broadcast subnet', () => {
    expect(computeSubnetInfo('192.168.1.1/31')).toMatchObject({
      firstUsable: '192.168.1.0', lastUsable: '192.168.1.1', usableHosts: 2, broadcast: null,
    });
    expect(computeSubnetInfo('192.168.1.1/32')).toMatchObject({
      firstUsable: '192.168.1.1', lastUsable: '192.168.1.1', usableHosts: 1, broadcast: null,
    });
    expect(computeSubnetInfo('192.168.1.1/30')?.broadcast).toBe('192.168.1.3');
  });
});
