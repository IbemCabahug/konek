import { sendSimplePdu, type PduResult, type TraceEvent, type WireTransfer } from '../engine';
import type { Scene } from './scenes';

export interface Trip {
  from: string;
  to: string;
  revision: number;
  result: PduResult;
  transfers: WireTransfer[];
  events: TraceEvent[];
  interrupted: boolean;
}

// Explorer owns an isolated network. Finish a single probe on virtual time,
// then play back its recorded hops without running the simulation again.
export function probe({ network, revision }: Scene, from: string, to: string, family?: 4 | 6): Trip {
  const { onWireTransfer, onTrace } = network;
  const transfers: WireTransfer[] = [];
  const events: TraceEvent[] = [];
  network.onTrace = (event) => events.push(event);
  network.onWireTransfer = (transfer) => transfers.push(transfer);
  try {
    let result: PduResult | undefined;
    const handle = sendSimplePdu(
      network,
      from,
      to,
      (response) => {
        result = response;
      },
      family,
    );
    if (!result) network.scheduler.advanceTo(network.now + 5000);
    if (!result || events.some((event) => event.action === 'sim-limit')) {
      handle.cancel();
      result = {
        ok: false,
        protocol: family === 6 ? 'ICMPv6' : 'ICMP',
        srcName: from,
        dstName: to,
        targetIp: '',
        summary: 'Test interrupted',
      };
      return { from, to, revision, result, transfers, events, interrupted: true };
    }
    return { from, to, revision, result, transfers, events, interrupted: false };
  } finally {
    network.onWireTransfer = onWireTransfer;
    network.onTrace = onTrace;
  }
}
