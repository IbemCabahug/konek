import { expect, it } from 'vitest';
import { buildScene, editScene } from '../src/discovery/scenes';
import { probe } from '../src/discovery/probe';

it('uses the live cable and captures just one trip, even on immediate failure', () => {
  const s = buildScene('D01', 'guided');
  const run = () => probe(s, 'PC1', 'PC2');
  const previous = () => {};
  s.network.onWireTransfer = previous;
  expect(run().result.ok).toBe(false);
  expect(s.network.onWireTransfer).toBe(previous);
  const wire = { type: 'connect', a: 'PC1', b: 'PC2' } as const;
  expect(editScene(s, wire)).toBe(true);
  const first = run();
  expect(first.result.ok).toBe(true);
  expect(first.transfers.map((t) => t.kind)).toEqual(['arp', 'arp', 'icmp', 'icmp']);
  expect(run().transfers.map((t) => t.kind)).toEqual(['icmp', 'icmp']);
  expect(first.transfers).toHaveLength(4);
  expect(s.revision).toBe(1);
  expect(editScene(s, { ...wire, type: 'disconnect' })).toBe(true);
  expect(run().result.ok).toBe(false);
  expect(buildScene('D01', 'guided').network.links.size).toBe(0);
});

it('rejects occupied, unknown and self endpoints without changing revision', () => {
  const s = buildScene('D01', 'a');
  const connect = (a: string, b: string) => editScene(s, { type: 'connect', a, b });
  expect(connect('PC1', 'PC1')).toBe(false);
  expect(connect('PC1', 'missing')).toBe(false);
  expect(connect('PC1', 'PC3')).toBe(true);
  expect(connect('PC1', 'PC2')).toBe(false);
  expect(s.revision).toBe(1);
});
