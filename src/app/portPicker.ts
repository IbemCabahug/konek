import { ApDevice, type Device, type Link, type NetInterface } from '../engine';

export interface PortPairSelection {
  aPort: string;
  bPort: string;
}

export interface PortPairValidation {
  ok: boolean;
  error?: string;
}

export type PortPairAction =
  | { action: 'connect'; occupied: [] }
  | { action: 'disconnect'; link: Link; occupied: [] }
  | { action: 'blocked'; message: string; occupied: Link[] };

export function describePort(iface: NetInterface): string {
  const medium = iface.medium === 'wifi' ? 'Wi-Fi' : 'Ethernet';
  const peer = iface.link?.other(iface);
  const usage = peer ? `already connected to ${peer.device.name}:${peer.name}` : 'available';
  const admin = iface.up ? '' : ', disabled';
  return `${iface.name} · ${medium} · ${usage}${admin}`;
}

/**
 * Picks the best compatible free physical port pair between two devices,
 * preferring Wi-Fi when one side is an Access Point and both share Wi-Fi ports.
 */
export function selectDefaultPortPair(devA: Device, devB: Device): PortPairSelection {
  const physA = devA.interfaces.filter((i) => !i.parent);
  const physB = devB.interfaces.filter((i) => !i.parent);
  for (const ia of physA) {
    const peer = ia.link?.other(ia);
    if (peer?.device === devB) return { aPort: ia.name, bPort: peer.name };
  }
  const freeA = physA.filter((i) => !i.link);
  const freeB = physB.filter((i) => !i.link);

  const apInvolved = (devA instanceof ApDevice) !== (devB instanceof ApDevice);
  if (apInvolved) {
    const wifiA = freeA.find((i) => i.medium === 'wifi');
    const wifiB = freeB.find((i) => i.medium === 'wifi');
    if (wifiA && wifiB) {
      return { aPort: wifiA.name, bPort: wifiB.name };
    }
  }

  for (const ia of freeA.filter((i) => i.medium === 'ethernet')) {
    const match = freeB.find((ib) => ib.medium === 'ethernet');
    if (match) {
      return { aPort: ia.name, bPort: match.name };
    }
  }

  return {
    aPort: (freeA[0] ?? physA[0])?.name ?? '',
    bPort: (freeB[0] ?? physB[0])?.name ?? '',
  };
}

/**
 * Validates whether two selected ports can be connected cleanly before submission.
 */
export function resolvePortPairAction(
  devA: Device,
  devB: Device,
  aPortName: string,
  bPortName: string,
): PortPairAction {
  if (!aPortName || !bPortName) {
    return { action: 'blocked', message: 'Choose a physical port on each device.', occupied: [] };
  }
  const ia = devA.getInterface(aPortName);
  const ib = devB.getInterface(bPortName);
  if (!ia || !ib || ia.parent || ib.parent) {
    return { action: 'blocked', message: 'Choose physical ports. A virtual interface uses its parent port.', occupied: [] };
  }
  if (ia === ib) {
    return { action: 'blocked', message: 'Choose two different ports.', occupied: [] };
  }
  if (ia.link && ia.link === ib.link) {
    return { action: 'disconnect', link: ia.link, occupied: [] };
  }
  const inUse = [ia, ib].filter((iface) => iface.link);
  if (inUse.length) {
    const connections = inUse.map((iface) => `${iface.device.name}: ${describePort(iface)}`);
    return {
      action: 'blocked',
      message: `A port can have one link. ${connections.join('. ')}. Choose a free port or disconnect the existing link.`,
      occupied: inUse.flatMap((iface) => (iface.link ? [iface.link] : [])),
    };
  }
  if (ia.medium !== ib.medium) {
    return {
      action: 'blocked',
      message: 'Choose two Ethernet ports for a cable, or a Wi-Fi client and access point for wireless.',
      occupied: [],
    };
  }
  if (ia.medium === 'wifi' && (devA instanceof ApDevice) === (devB instanceof ApDevice)) {
    return {
      action: 'blocked',
      message: 'A Wi-Fi link requires an access point and a Wi-Fi client. Choose an access point or use Ethernet.',
      occupied: [],
    };
  }
  if (devA === devB) {
    return {
      action: 'blocked',
      message: 'Choose ports on separate devices. You can build a loop with multiple switches after enabling Spanning Tree.',
      occupied: [],
    };
  }
  const topologyError = devA.network.connectionError(ia, ib);
  if (topologyError) return { action: 'blocked', message: topologyError, occupied: [] };
  return { action: 'connect', occupied: [] };
}

export function validatePortPair(
  devA: Device,
  devB: Device,
  aPortName: string,
  bPortName: string,
): PortPairValidation {
  const result = resolvePortPairAction(devA, devB, aPortName, bPortName);
  if (result.action === 'connect') return { ok: true };
  return {
    ok: false,
    error: result.action === 'blocked' ? result.message : 'These ports are already connected.',
  };
}
