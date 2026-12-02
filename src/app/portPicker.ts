import { ApDevice, type Device } from '../engine';

export interface PortPairSelection {
  aPort: string;
  bPort: string;
}

export interface PortPairValidation {
  ok: boolean;
  error?: string;
}

/**
 * Picks the best compatible free physical port pair between two devices,
 * preferring Wi-Fi when one side is an Access Point and both share Wi-Fi ports.
 */
export function selectDefaultPortPair(devA: Device, devB: Device): PortPairSelection {
  const physA = devA.interfaces.filter((i) => !i.parent);
  const physB = devB.interfaces.filter((i) => !i.parent);
  const freeA = physA.filter((i) => !i.link);
  const freeB = physB.filter((i) => !i.link);

  const apInvolved = devA instanceof ApDevice || devB instanceof ApDevice;
  if (apInvolved) {
    const wifiA = freeA.find((i) => i.medium === 'wifi');
    const wifiB = freeB.find((i) => i.medium === 'wifi');
    if (wifiA && wifiB) {
      return { aPort: wifiA.name, bPort: wifiB.name };
    }
  }

  for (const ia of freeA) {
    const match = freeB.find((ib) => ib.medium === ia.medium);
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
export function validatePortPair(
  devA: Device,
  devB: Device,
  aPortName: string,
  bPortName: string,
): PortPairValidation {
  if (!aPortName || !bPortName) {
    return { ok: false, error: 'Both devices need an available port to connect.' };
  }
  const ia = devA.getInterface(aPortName);
  const ib = devB.getInterface(bPortName);
  if (!ia || !ib) {
    return { ok: false, error: 'Selected port is no longer available.' };
  }
  if (ia.link) {
    return { ok: false, error: `${devA.name}:${ia.name} is already connected.` };
  }
  if (ib.link) {
    return { ok: false, error: `${devB.name}:${ib.name} is already connected.` };
  }
  if (ia.medium !== ib.medium) {
    return {
      ok: false,
      error: `Cannot connect ${ia.medium.toUpperCase()} (${ia.name}) to ${ib.medium.toUpperCase()} (${ib.name}). Pick matching ports.`,
    };
  }
  if (ia.medium === 'wifi' && !(devA instanceof ApDevice) && !(devB instanceof ApDevice)) {
    return {
      ok: false,
      error: 'A Wi-Fi link requires a Wireless Access Point on one side.',
    };
  }
  return { ok: true };
}
