import { expect, it } from 'vitest';
import { communities } from '../src/discovery/communities';
import { communityIds } from '../src/discovery/scenes';
import { missionFor } from '../src/discovery/missions';
import { ip, pc } from '../src/discovery/investigation';
import { detours } from '../src/discovery/detours';
import { checkCases } from './investigation-cases';
checkCases(['D34', 'D35'] as const, detours);

checkCases(['D31', 'D32', 'D33'] as const, communities);
it('links each journey to its routing lab', () => {
  expect(communityIds.map((id) => missionFor(id).lab)).toEqual(['L03', 'L04', 'L13', 'L14', 'L14']);
});
it('D31 keeps the neighbor when a gateway is unreachable', () => {
  const t = communities('D31', 'guided', 0);
  expect(t.test().rows.map((r) => r.ok)).toEqual([true, false]);
  t.edit('outside');
  expect(t.accept(t.test())).toBe(false);
  t.edit(t.cue());
  expect(t.accept(t.test())).toBe(true);
});
it('D32 distinguishes a request from a stranded reply', () => {
  for (const v of ['guided', 'a'] as const) {
    const t = communities('D32', v, 0);
    const row = t.test().rows[1];
    expect(row.detail).toContain(v === 'guided' ? 'Reply stopped' : 'Request stopped');
    expect(row.trip!.events.some((e) => e.action === 'route-miss')).toBe(true);
  }
});
it('D33 refuses a hidden static shortcut even when the remote desk replies', () => {
  const t = communities('D33', 'guided', 0);
  t.test();
  t.edit('share-R1');
  pc(t.scene, 'R2').addRoute(ip('192.168.10.0'), 24, ip('10.0.0.1'));
  pc(t.scene, 'R1').addRoute(ip('192.168.20.0'), 24, ip('10.0.0.2'));
  const r = t.test();
  expect(r.rows[1].ok).toBe(true);
  expect(t.accept(r)).toBe(false);
});
