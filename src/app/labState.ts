import { serializeNetwork, type Network } from '../engine';

/**
 * Computes a position-independent fingerprint of topology and device
 * configuration so UI checks can detect edits since the last lab grade.
 */
export function networkConfigFingerprint(net: Network): string {
  const snap = serializeNetwork(net, {});
  return JSON.stringify({
    version: snap.schemaVersion,
    devices: snap.devices.map(({ x: _x, y: _y, ...rest }) => rest),
    links: snap.links,
  });
}
