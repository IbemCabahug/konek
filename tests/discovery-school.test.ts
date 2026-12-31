import { describe, expect, it } from 'vitest';
import { buildSchoolActivity, schoolMissions, type SchoolMissionId } from '../src/discovery/school';
import type { CaseId } from '../src/discovery/scenes';

describe('school Explorer missions', () => {
  it('compares local and remote outcomes before restoring the outside path', () => {
    const a = buildSchoolActivity('D06', 'guided', 0);
    expect(a.run('repair').evidence[0].passed).toBe(false);
    const baseline = a.run('compare');
    expect(baseline.evidence.map((e) => e.passed)).toEqual([true, false]);
    expect(baseline.solved).toBe(false);
    expect(a.run('repair').solved).toBe(false);
    expect(a.run('compare').evidence.map((e) => e.passed)).toEqual([true, true]);
    expect(a.run('compare').solved).toBe(true);
  });

  it('uses real Wi-Fi association, DHCP and reachability as separate tests', () => {
    const a = buildSchoolActivity('D07', 'guided', 0);
    expect(a.run('request').evidence[0].passed).toBe(false);
    expect(a.run('join').evidence[0].passed).toBe(true);
    expect(a.run('test').evidence[0].passed).toBe(false);
    expect(a.run('request').evidence[0].passed).toBe(true);
    expect(a.run('test').solved).toBe(true);
  });

  it('displays the observed packet path in order and requires both trips', () => {
    const a = buildSchoolActivity('D08', 'guided', 0);
    const remote = a.run('remote');
    expect(remote.evidence[0].trip?.transfers.some((t) => t.fromDeviceId === 'R1')).toBe(true);
    expect(remote.solved).toBe(false);
    const local = a.run('local');
    expect(local.evidence[0].trip?.transfers.some((t) => t.fromDeviceId === 'R1')).toBe(false);
    expect(local.solved).toBe(true);
  });

  it('checks HTTP by address and checks lookup separately before fetching by name', () => {
    const a = buildSchoolActivity('D09', 'guided', 0);
    expect(a.run('direct').evidence[0].passed).toBe(true);
    expect(a.run('named').evidence[0].passed).toBe(false);
    expect(a.run('add-name').solved).toBe(false);
    expect(a.run('named').evidence.map((e) => e.passed)).toEqual([true, true]);
    expect(a.run('named').solved).toBe(true);
  });

  it('repairs address assignment separately from Wi-Fi on a return visit', () => {
    const a = buildSchoolActivity('D07', 'review', 0);
    expect(a.run('join').evidence[0].passed).toBe(true);
    expect(a.run('request').evidence[0].passed).toBe(false);
    expect(a.run('enable-address-service').evidence[0].passed).toBe(true);
    expect(a.run('request').evidence[0].passed).toBe(true);
    expect(a.run('test').solved).toBe(true);
  });

  it('tests the local classroom and the routed school website in every capstone case', () => {
    for (const variant of ['guided', 'a', 'b', 'review'] as const) {
      const a = buildSchoolActivity('D10', variant, 0);
      expect(a.run('check').solved).toBe(false);
      for (const action of ['wire-class', 'wire-route', 'school-name']) a.run(action);
      expect(a.run('check').evidence.map((e) => e.passed)).toEqual([true, true, true]);
      expect(a.run('check').solved).toBe(true);
    }
  });

  const variants: CaseId[] = ['guided', 'a', 'b', 'review'];
  it.each(['D06', 'D07', 'D08', 'D09', 'D10'] as SchoolMissionId[])('%s changes the task in each version', (id) => {
    const tasks = variants.map((variant) => buildSchoolActivity(id, variant, 0).task);
    expect(new Set(tasks).size).toBe(variants.length);
    expect(buildSchoolActivity(id, 'a', 1).task).not.toBe(tasks[1]);
    expect(schoolMissions[id].lab).toMatch(/^[BL]\d\d$/);
  });
});
