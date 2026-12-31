import { expect, it } from 'vitest';
import { guardians } from '../src/discovery/guardians';
import { pc } from '../src/discovery/investigation';
import { cable, guardianIds } from '../src/discovery/scenes';
import { missionFor } from '../src/discovery/missions';
import { edge } from '../src/discovery/edge';
import { checkCases } from './investigation-cases';
checkCases(['D38', 'D39'] as const, edge);

checkCases(['D36', 'D37', 'D40'] as const, guardians);
it('requires a specific decision on the fresh flow, even if an unrelated rule drops it', () => {
  for (const id of ['D36', 'D37', 'D40'] as const) {
    const t = guardians(id, 'guided', 0);
    t.test();
    if (id === 'D40') t.edit('wire-H1');
    t.edit(t.cue());
    expect(t.accept(t.test())).toBe(true);
    const fw = pc(t.scene, 'FW1').fw;
    fw.filter.forward.rules = [];
    fw.addFilterRule('forward', { proto: id === 'D36' ? 'icmp' : 'tcp' }, 'drop');
    expect(t.accept(t.test())).toBe(false);
  }
});
it('rejects a missing cable after a real denial', () => {
  const t = guardians('D36', 'guided', 0);
  t.test();
  t.edit(t.cue());
  expect(t.accept(t.test())).toBe(true);
  t.scene.network.disconnect(cable(t.scene, 'H1', 'FW1')!.id);
  expect(t.accept(t.test())).toBe(false);
});
it('links to the matching defensive labs', () => {
  expect(guardianIds.map((id) => missionFor(id).lab)).toEqual(['L15', 'L15', 'L16', 'L18', 'L19']);
});

it('replays a permitted page and a stopped request on opposite sides of the firewall', () => {
  const t = guardians('D37', 'guided', 0);
  t.test();
  t.edit(t.cue());
  const [visit, , stop] = t.test().rows;
  expect(visit.replay?.transfers.some((h) => h.fromDeviceId === 'SRV1')).toBe(true);
  expect(stop.replay?.transfers.some((h) => h.toDeviceId === 'FW1')).toBe(true);
  expect(stop.replay?.transfers.some((h) => h.toDeviceId === 'SRV2')).toBe(false);
});
