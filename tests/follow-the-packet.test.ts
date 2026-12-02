import { expect, it } from 'vitest';
import { IpDevice, parseIp, type WireTransfer } from '../src/engine';
import { buildLabNetwork, gradeLab } from '../src/labs';
import { WirePlaybackQueue } from '../src/app/wirePlayback';

it('reproduces the ticket, accepts the repair, and detects collateral damage', () => {
  const { network, lab } = buildLabNetwork('L23');
  const results = () => gradeLab(network, lab).results.map(r => r.pass);
  expect(results()).toEqual([true, true, false]);
  const pc = network.devices.get('PC1') as IpDevice;
  pc.delRoute(0, 0);
  expect(pc.addRoute(0, 0, parseIp('192.168.1.1')!)).toBeNull();
  expect(results()).toEqual([true, true, true]);
  (network.devices.get('PC2') as IpDevice).delRoute(0, 0);
  expect(results()).toEqual([true, false, true]);
});

it('replays every probe hop on a busy link without combining simultaneous pulses on it', () => {
  const q = new WirePlaybackQueue();
  const hop: WireTransfer = { id: 0, fromDeviceId: 'A', toDeviceId: 'B', linkId: 'AB', kind: 'icmp', start: 1, end: 2 };
  for (let id = 0; id < 32; id++) {
    q.enqueue({ ...hop, id, kind: 'udp' }, false);
    q.enqueue({ ...hop, id }, true);
  }
  const ids: number[] = [];
  while (q.length) {
    const batch = q.nextBatch();
    expect(batch).toHaveLength(1);
    if (batch[0].kind === 'icmp') ids.push(batch[0].id);
  }
  expect(ids).toEqual(Array.from({ length: 32 }, (_, i) => i));
});