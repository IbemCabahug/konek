import { describe, expect, it } from 'vitest';
import { IpDevice, restoreNetwork, serializeNetwork } from '../src/engine';
import { buildLabNetwork, generateRandomOutage, gradeLab } from '../src/labs';
import {
  buildStarterCustomLab,
  parseCustomLabJson,
  resolveStoredProject,
  type StoredProject,
} from '../src/storage';

describe('Saved challenge and teacher lab recovery (Track A1)', () => {
  it.each([['L10','eth0'],['L12','wlan0']])('keeps the DHCP port without a stale lease in %s',(id,port)=>{
    const {network,positions}=buildLabNetwork(id);
    const host=network.devices.get('H1') as IpDevice;
    host.dhcpClientPort=port;
    const restored=restoreNetwork(serializeNetwork(network,positions)).network.devices.get('H1') as IpDevice;
    expect(restored.dhcpClientPort).toBe(port);
    expect(restored.getInterface(port)?.ip).toBeNull();
  });
  it('restores a saved Random Outage with its original checks and reset baseline', () => {
    const gen = generateRandomOutage(0);
    // Simulate learner fixing R1 g0/1 and saving mid-lab
    gen.network.devices.get('R1')!.getInterface('g0/1')!.up = true;
    const saved = serializeNetwork(gen.network, gen.positions);

    const proj: StoredProject = {
      id: 'proj-outage-1',
      name: gen.lab.title,
      mode: gen.lab.mode,
      labId: gen.lab.id,
      exercise: gen.lab,
      updatedAt: Date.now(),
      save: saved,
    };

    const resolved = resolveStoredProject(proj, []);
    expect(resolved.status).toBe('ok');
    if (resolved.status !== 'ok') throw new Error('expected ok');
    expect(resolved.lab?.id).toBe('OUTAGE-1');
    expect(resolved.lab?.customSave).toBeDefined();
    // Reset baseline must still have the fault (R1 g0/1 down) while reopened network has learner's fix
    const resetBaseline = restoreNetwork(resolved.lab!.customSave!);
    expect(resetBaseline.network.devices.get('R1')?.getInterface('g0/1')?.up).toBe(false);
    expect(resolved.network.devices.get('R1')?.getInterface('g0/1')?.up).toBe(true);
    expect(gradeLab(resolved.network, resolved.lab!).allPassed).toBe(true);
  });

  it('keeps original snapshot checks even if the teacher lab is deleted or edited later', () => {
    const gen = generateRandomOutage(1);
    const baseSave = serializeNetwork(gen.network, gen.positions);
    const customFile = buildStarterCustomLab('Quiz 1', 'learning', baseSave, gen.network);
    const parsed = parseCustomLabJson(JSON.stringify(customFile));

    const proj: StoredProject = {
      id: 'proj-teacher-1',
      name: customFile.title,
      mode: customFile.mode,
      labId: customFile.id,
      exercise: parsed.lab,
      updatedAt: Date.now(),
      save: serializeNetwork(parsed.network, parsed.positions),
    };

    // Teacher later edits title & removes all custom labs from local store
    const editedCustom = { ...customFile, title: 'Quiz 1 (Edited)', objectives: ['Changed'] };

    const resolvedMissing = resolveStoredProject(proj, []);
    expect(resolvedMissing.status).toBe('ok');
    if (resolvedMissing.status === 'ok') {
      expect(resolvedMissing.lab?.title).toBe('Quiz 1');
    }

    const resolvedEdited = resolveStoredProject(proj, [editedCustom]);
    expect(resolvedEdited.status).toBe('ok');
    if (resolvedEdited.status === 'ok') {
      expect(resolvedEdited.lab?.title).toBe('Quiz 1');
      expect(resolvedEdited.lab?.objectives).toEqual(customFile.objectives);
    }
  });

  it('reconstructs legacy OUTAGE-N projects that lack a saved exercise snapshot', () => {
    const gen = generateRandomOutage(1);
    const h1 = gen.network.devices.get('H1') as IpDevice;
    const proj: StoredProject = {
      id: 'proj-legacy-outage',
      name: 'Legacy Outage 2',
      mode: 'troubleshooting',
      labId: 'OUTAGE-2',
      updatedAt: Date.now(),
      save: serializeNetwork(gen.network, gen.positions),
    };

    expect(h1.staticRoutes.some((r) => r.prefix === 0)).toBe(true);
    const resolved = resolveStoredProject(proj, []);
    expect(resolved.status).toBe('ok');
    if (resolved.status === 'ok') {
      expect(resolved.lab?.id).toBe('OUTAGE-2');
      expect(resolved.lab?.checks.some((c) => c.check === 'gateway')).toBe(true);
    }
  });

  it('returns non-destructive missing-exercise recovery when a legacy custom lab ID is gone', () => {
    const gen = generateRandomOutage(0);
    const proj: StoredProject = {
      id: 'proj-orphaned',
      name: 'Deleted Teacher Lab Work',
      mode: 'learning',
      labId: 'CUST-GONE-9999',
      updatedAt: Date.now(),
      save: serializeNetwork(gen.network, gen.positions),
    };

    const resolved = resolveStoredProject(proj, []);
    expect(resolved.status).toBe('missing-exercise');
    if (resolved.status === 'missing-exercise') {
      expect(resolved.project.id).toBe('proj-orphaned');
      expect(resolved.network.devices.has('R1')).toBe(true);
    }
  });

  it('rejects poisoned exercise snapshots safely', () => {
    const gen = generateRandomOutage(0);
    const poisoned = JSON.parse(
      '{"id":"OUTAGE-1","mode":"troubleshooting","title":"Bad","objectives":[],"hints":[],"explanation":"","checks":[{"check":"interfaceUp"}],"__proto__":{"polluted":true}}',
    );
    const proj: StoredProject = {
      id: 'proj-poisoned',
      name: 'Poisoned',
      mode: 'troubleshooting',
      labId: 'CUST-UNKNOWN',
      exercise: poisoned,
      updatedAt: Date.now(),
      save: serializeNetwork(gen.network, gen.positions),
    };

    const resolved = resolveStoredProject(proj, []);
    expect(resolved.status).toBe('missing-exercise');
    expect(({} as { polluted?: unknown }).polluted).toBeUndefined();
  });
});
