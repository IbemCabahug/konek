import { expect, it } from 'vitest';
import { city } from '../src/discovery/city';
import { pc } from '../src/discovery/investigation';
import { probe } from '../src/discovery/probe';
import { missionFor } from '../src/discovery/missions';
import { cityIds } from '../src/discovery/scenes';
import { ring } from '../src/discovery/ring';
import { checkCases } from './investigation-cases';
checkCases(['D44', 'D45'] as const, ring);
checkCases(['D41', 'D42', 'D43'] as const, city);
it('never substitutes IPv4 for an explicit IPv6 request or vice versa', () => {
  const s = city('D41', 'guided', 0).scene;
  expect(probe(s, 'H1', 'H2').result.protocol).toBe('ICMP');
  expect(probe(s, 'H1', 'H2', 6).result.protocol).toBe('ICMPv6');
  pc(s, 'H2').setIpv6('eth0', null);
  expect(probe(s, 'H1', 'H2', 6).result.ok).toBe(false);
  expect(probe(s, 'H1', 'H2', 4).result.ok).toBe(true);
  const other = city('D41', 'a', 0).scene;
  pc(other, 'H1').setIp('eth0', null);
  expect(probe(other, 'H2', 'H1', 4).result.ok).toBe(false);
  expect(probe(other, 'H2', 'H1', 6).result.ok).toBe(true);
});
it('requires actual neighbor reuse before expiry', () => {
  const t = city('D42', 'guided', 0);
  t.test();
  t.edit('keep');
  t.scene.network.scheduler.advanceTo(t.scene.network.now + 61000);
  const expired = t.test();
  expect(expired.rows[0].ok).toBe(true);
  expect(t.accept(expired)).toBe(false);
  expect(t.edit('keep')).toBe(true);
  expect(t.accept(t.test())).toBe(true);
});
it('keeps the IPv4 control working across the IPv6 fix', () => {
  const t = city('D43', 'guided', 0);
  t.test();
  t.edit(t.cue());
  pc(t.scene, 'H1').delRoute(0, 0);
  expect(t.accept(t.test())).toBe(false);
});
it('links to dual stack and spanning tree labs', () => {
  expect(cityIds.map((id) => missionFor(id).lab)).toEqual(['L17', 'L17', 'L17', 'L09', 'L09']);
});
