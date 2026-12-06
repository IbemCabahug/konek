import {
  ApDevice,
  IpDevice,
  L3SwitchDevice,
  SwitchDevice,
  ipToString,
  parseAndRestoreProject,
  restoreNetwork,
  type Network,
  type SaveFile,
} from '../engine';
import type { CustomLabFile, LabCheck, LabDefinition } from '../labs';

export const MAX_IMPORT_JSON_BYTES = 1_048_576;
const MAX_LAB_JSON_CHARS = 1_000_000;
const CUSTOM_ID_RE = /^[A-Za-z0-9_-]{2,40}$/;
const utf8Encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

export function assertJsonWithinSizeLimit(rawText: string, maxBytes = MAX_IMPORT_JSON_BYTES): void {
  if (typeof rawText !== 'string' || rawText.length > maxBytes) {
    throw new Error(`Imported JSON exceeds ${maxBytes} byte limit`);
  }
  if (utf8Encoder && utf8Encoder.encode(rawText).byteLength > maxBytes) {
    throw new Error(`Imported JSON exceeds ${maxBytes} byte limit`);
  }
}

function isNonEmptyString(v: unknown, maxLen = 240): v is string {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= maxLen;
}

function isStringArray(v: unknown, minLen: number, maxLen = 20): v is string[] {
  return (
    Array.isArray(v) &&
    v.length >= minLen &&
    v.length <= maxLen &&
    v.every((item) => isNonEmptyString(item, 400))
  );
}

function validateLabCheck(raw: unknown): raw is LabCheck {
  if (!raw || typeof raw !== 'object') return false;
  const c = raw as Record<string, unknown>;
  switch (c.check) {
    case 'interfaceIPv4':
      return (
        isNonEmptyString(c.device, 40) &&
        isNonEmptyString(c.port, 24) &&
        isNonEmptyString(c.address, 32) &&
        typeof c.prefix === 'number' &&
        Number.isInteger(c.prefix) &&
        c.prefix >= 0 &&
        c.prefix <= 32
      );
    case 'interfaceUp':
      return isNonEmptyString(c.device, 40) && isNonEmptyString(c.port, 24);
    case 'linkPresent': {
      const link = c.link as Record<string, unknown> | undefined;
      const a = link?.a as Record<string, unknown> | undefined;
      const b = link?.b as Record<string, unknown> | undefined;
      return Boolean(
        link &&
          isNonEmptyString(link.id, 80) &&
          a &&
          isNonEmptyString(a.device, 40) &&
          isNonEmptyString(a.port, 24) &&
          b &&
          isNonEmptyString(b.device, 40) &&
          isNonEmptyString(b.port, 24),
      );
    }
    case 'gateway':
      return isNonEmptyString(c.device, 40) && isNonEmptyString(c.address, 32);
    case 'routePresent':
      return (
        isNonEmptyString(c.device, 40) &&
        isNonEmptyString(c.network, 32) &&
        typeof c.prefix === 'number' &&
        Number.isInteger(c.prefix) &&
        c.prefix >= 0 &&
        c.prefix <= 32 &&
        isNonEmptyString(c.via, 32)
      );
    case 'ping':
    case 'ping6':
      return (
        isNonEmptyString(c.source, 40) &&
        isNonEmptyString(c.destination, 40) &&
        typeof c.success === 'boolean'
      );
    case 'coldArpExchange':
    case 'ndpExchange':
      return isNonEmptyString(c.source, 40) && isNonEmptyString(c.destination, 40);
    case 'switchPortVlan':
      return (
        isNonEmptyString(c.device, 40) &&
        isNonEmptyString(c.port, 24) &&
        (c.mode === 'access' || c.mode === 'trunk') &&
        (c.accessVlan === undefined || Number.isInteger(c.accessVlan)) &&
        (c.allowedVlan === undefined || Number.isInteger(c.allowedVlan))
      );
    case 'subinterface':
      return (
        isNonEmptyString(c.device, 40) &&
        isNonEmptyString(c.port, 24) &&
        typeof c.vlanId === 'number' &&
        Number.isInteger(c.vlanId) &&
        isNonEmptyString(c.address, 32) &&
        typeof c.prefix === 'number' &&
        Number.isInteger(c.prefix)
      );
    case 'tracerouteHops':
      return (
        isNonEmptyString(c.source, 40) &&
        isNonEmptyString(c.destination, 40) &&
        isStringArray(c.expectedHops, 1, 30)
      );
    case 'stpRoot':
      return isNonEmptyString(c.device, 40);
    case 'stpConverged':
      return typeof c.blockedMin === 'number' && Number.isInteger(c.blockedMin) && c.blockedMin >= 0;
    case 'dhcpEnabled':
    case 'ipv6RoutingEnabled':
      return isNonEmptyString(c.device, 40);
    case 'ipInRange':
      return (
        isNonEmptyString(c.device, 40) &&
        isNonEmptyString(c.port, 24) &&
        isNonEmptyString(c.start, 32) &&
        isNonEmptyString(c.end, 32) &&
        typeof c.prefix === 'number' &&
        Number.isInteger(c.prefix) &&
        (c.leaseFrom === undefined || isNonEmptyString(c.leaseFrom, 40))
      );
    case 'dnsResolve':
      return (
        isNonEmptyString(c.source, 40) &&
        isNonEmptyString(c.hostname, 120) &&
        isNonEmptyString(c.expectedIp, 32) &&
        (c.fallbackHostname === undefined || isNonEmptyString(c.fallbackHostname, 120))
      );
    case 'httpGetCheck':
      return (
        isNonEmptyString(c.source, 40) &&
        isNonEmptyString(c.url, 200) &&
        typeof c.expectedStatus === 'number' &&
        Number.isInteger(c.expectedStatus) &&
        (c.fallbackHostname === undefined || isNonEmptyString(c.fallbackHostname, 120))
      );
    case 'wifiAssociated':
      return (
        isNonEmptyString(c.client, 40) &&
        isNonEmptyString(c.ap, 40) &&
        isNonEmptyString(c.ssid, 64) &&
        (c.security === undefined || c.security === 'open' || c.security === 'wpa2')
      );
    case 'dynamicRoute':
      return (
        isNonEmptyString(c.device, 40) &&
        (c.protocol === 'rip' || c.protocol === 'ospf') &&
        isNonEmptyString(c.network, 32) &&
        typeof c.prefix === 'number' &&
        Number.isInteger(c.prefix)
      );
    case 'ospfNeighbors':
      return isNonEmptyString(c.device, 40) && typeof c.minCount === 'number' && Number.isInteger(c.minCount);
    case 'ospfFailover':
      return isNonEmptyString(c.router, 40) && isNonEmptyString(c.source, 40) && isNonEmptyString(c.destination, 40);
    case 'aclRulePresent':
      return (
        isNonEmptyString(c.device, 40) &&
        (c.verdict === 'accept' || c.verdict === 'drop') &&
        (c.proto === undefined || c.proto === 'icmp' || c.proto === 'tcp' || c.proto === 'udp')
      );
    case 'natEnabled':
      return (
        isNonEmptyString(c.device, 40) &&
        isNonEmptyString(c.outIface, 24) &&
        (c.source === undefined || isNonEmptyString(c.source, 40)) &&
        (c.destination === undefined || isNonEmptyString(c.destination, 40)) &&
        (c.url === undefined || isNonEmptyString(c.url, 200)) &&
        (c.expectedTranslatedIp === undefined || isNonEmptyString(c.expectedTranslatedIp, 32))
      );
    case 'vlanIsolation':
      return (
        isNonEmptyString(c.source, 40) &&
        isNonEmptyString(c.target, 40) &&
        isNonEmptyString(c.switchDevice, 40) &&
        isNonEmptyString(c.targetPort, 24) &&
        typeof c.sharedVlan === 'number' &&
        Number.isInteger(c.sharedVlan) &&
        typeof c.expectedTargetVlan === 'number' &&
        Number.isInteger(c.expectedTargetVlan)
      );
    case 'portSecurity':
      return (
        isNonEmptyString(c.device, 40) &&
        isNonEmptyString(c.port, 24) &&
        (c.maxMacs === undefined ||
          (typeof c.maxMacs === 'number' && Number.isInteger(c.maxMacs) && c.maxMacs >= 1 && c.maxMacs <= 16)) &&
        (c.violation === undefined || c.violation === 'restrict' || c.violation === 'shutdown') &&
        (c.requireViolation === undefined || typeof c.requireViolation === 'boolean') &&
        (c.authorized === undefined || isNonEmptyString(c.authorized, 40)) &&
        (!c.requireViolation || isNonEmptyString(c.authorized, 40))
      );
    case 'l3RoutingEnabled':
      return isNonEmptyString(c.device, 40);
    case 'sviIPv4':
      return (
        isNonEmptyString(c.device, 40) &&
        typeof c.vlanId === 'number' &&
        Number.isInteger(c.vlanId) &&
        c.vlanId >= 1 &&
        c.vlanId <= 4094 &&
        isNonEmptyString(c.address, 32) &&
        typeof c.prefix === 'number' &&
        Number.isInteger(c.prefix) &&
        c.prefix >= 0 &&
        c.prefix <= 32
      );
    default:
      return false;
  }
}

export function customLabToDefinition(file: CustomLabFile): LabDefinition {
  return {
    id: file.id,
    mode: file.mode,
    base: 'CUSTOM',
    title: file.title,
    objectives: [...file.objectives],
    hints: [...file.hints],
    checks: [...file.checks],
    explanation: file.explanation,
    isCustom: true,
    customSave: file.project,
  };
}

export function exportProjectJson(save: SaveFile): string {
  return JSON.stringify(save, null, 2);
}

export function importProjectJson(rawText: string): {
  save: SaveFile;
  network: Network;
  positions: Record<string, { x: number; y: number }>;
} {
  return parseAndRestoreProject(rawText);
}

export function exportCustomLabJson(file: CustomLabFile): string {
  return JSON.stringify(file, null, 2);
}

function validateCustomLabObject(raw: unknown): {
  file: CustomLabFile;
  lab: LabDefinition;
  network: Network;
  positions: Record<string, { x: number; y: number }>;
} {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Custom lab JSON must be an object');
  }
  const obj = raw as Record<string, unknown>;
  if (obj.schema !== 'konek-lab' || obj.schemaVersion !== 1) {
    throw new Error('Unsupported lab schema or schemaVersion (expected konek-lab v1)');
  }
  if (typeof obj.id !== 'string' || !CUSTOM_ID_RE.test(obj.id)) {
    throw new Error('Custom lab id must be 2-40 characters (letters, digits, "-", "_")');
  }
  if (obj.mode !== 'learning' && obj.mode !== 'troubleshooting') {
    throw new Error('Custom lab mode must be "learning" or "troubleshooting"');
  }
  if (!isNonEmptyString(obj.title, 120)) {
    throw new Error('Custom lab must include a non-empty title');
  }
  if (!isStringArray(obj.objectives, 1, 12)) {
    throw new Error('Custom lab must include 1-12 objective strings');
  }
  if (obj.hints !== undefined && !isStringArray(obj.hints, 0, 12)) {
    throw new Error('Custom lab hints must be an array of strings');
  }
  if (!isNonEmptyString(obj.explanation, 500)) {
    throw new Error('Custom lab must include a concise explanation');
  }
  if (!Array.isArray(obj.checks) || obj.checks.length < 1 || obj.checks.length > 24) {
    throw new Error('Custom lab must define 1-24 typed checks');
  }
  for (let i = 0; i < obj.checks.length; i++) {
    if (!validateLabCheck(obj.checks[i])) {
      throw new Error(`Invalid lab check at index ${i}`);
    }
  }
  if (!obj.project || typeof obj.project !== 'object') {
    throw new Error('Custom lab must include a valid "project" SaveFile');
  }
  const restored = restoreNetwork(obj.project as SaveFile);
  const file: CustomLabFile = {
    schema: 'konek-lab',
    schemaVersion: 1,
    id: obj.id,
    mode: obj.mode,
    title: obj.title.trim(),
    objectives: obj.objectives.map((s) => s.trim()),
    hints: Array.isArray(obj.hints) ? obj.hints.map((s) => s.trim()) : [],
    explanation: obj.explanation.trim(),
    checks: obj.checks as LabCheck[],
    project: obj.project as SaveFile,
  };
  return {
    file,
    lab: customLabToDefinition(file),
    network: restored.network,
    positions: restored.positions,
  };
}

export function parseCustomLabJson(rawText: string): {
  file: CustomLabFile;
  lab: LabDefinition;
  network: Network;
  positions: Record<string, { x: number; y: number }>;
} {
  try {
    assertJsonWithinSizeLimit(rawText, MAX_LAB_JSON_CHARS);
  } catch {
    throw new Error('Custom lab JSON exceeds 1 MB limit');
  }
  let raw: unknown;
  try {
    raw = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid custom lab JSON syntax');
  }
  return validateCustomLabObject(raw);
}

export type ParsedImportResult =
  | {
      kind: 'custom-lab';
      file: CustomLabFile;
      lab: LabDefinition;
      network: Network;
      positions: Record<string, { x: number; y: number }>;
    }
  | {
      kind: 'project';
      save: SaveFile;
      network: Network;
      positions: Record<string, { x: number; y: number }>;
    };

/**
 * Enforces the import size limit before calling `JSON.parse`, then dispatches
 * once on the decoded object to either Teacher Lab (`konek-lab`) or Project (`konek`) validation.
 */
export function parseImportedJsonText(rawText: string): ParsedImportResult {
  assertJsonWithinSizeLimit(rawText, MAX_IMPORT_JSON_BYTES);
  const parsed: unknown = JSON.parse(rawText);
  if (parsed && typeof parsed === 'object' && (parsed as { schema?: unknown }).schema === 'konek-lab') {
    assertJsonWithinSizeLimit(rawText, MAX_LAB_JSON_CHARS);
    return {
      kind: 'custom-lab',
      ...validateCustomLabObject(parsed),
    };
  }
  const restored = restoreNetwork(parsed as SaveFile);
  return {
    kind: 'project',
    save: parsed as SaveFile,
    ...restored,
  };
}

export function buildStarterCustomLab(
  title: string,
  mode: 'learning' | 'troubleshooting',
  save: SaveFile,
  network: Network,
): CustomLabFile {
  const cleanTitle = title.trim() || 'Custom KONEK Lab';
  const slug = cleanTitle
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20);
  const id = `CUST-${slug || 'LAB'}-${Date.now().toString(36).slice(-4).toUpperCase()}`;

  const checks: LabCheck[] = [];
  const ipHosts: IpDevice[] = [];
  for (const dev of network.devices.values()) {
    if (dev instanceof IpDevice && dev.kind === 'host' && dev.interfaces.some((i) => i.ip)) {
      ipHosts.push(dev);
    }
  }
  const configuredDevices = [...network.devices.values()].filter(
    (d) => d instanceof IpDevice && d.interfaces.some((i) => i.ip),
  ) as IpDevice[];

  for (const d of configuredDevices.slice(0, 2)) {
    const firstIp = d.interfaces.find((i) => i.ip);
    if (firstIp?.ip) {
      checks.push({
        check: 'interfaceIPv4',
        device: d.id,
        port: firstIp.name,
        address: ipToString(firstIp.ip.addr),
        prefix: firstIp.ip.prefix,
      });
    }
  }
  if (ipHosts.length >= 2) {
    checks.push({
      check: 'ping',
      source: ipHosts[0].id,
      destination: ipHosts[1].id,
      success: true,
    });
  }
  if (checks.length === 0) {
    const firstDev = [...network.devices.values()][0];
    const firstPort = firstDev?.interfaces[0];
    if (firstDev && firstPort) {
      checks.push({ check: 'interfaceUp', device: firstDev.id, port: firstPort.name });
    } else {
      checks.push({ check: 'interfaceUp', device: 'H1', port: 'eth0' });
    }
  }

  return {
    schema: 'konek-lab',
    schemaVersion: 1,
    id,
    mode,
    title: cleanTitle,
    objectives: [
      'Inspect the topology and verify interface addressing.',
      'Confirm end-to-end reachability across the configured devices.',
    ],
    hints: ['Edit checks/objectives in this JSON before sharing with students.'],
    explanation: `Custom KONEK exercise exported from "${cleanTitle}".`,
    checks,
    project: save,
  };
}

function isVirtualInterfaceName(port: string): boolean {
  return /^[^.]+\.\d+$/.test(port) || /^vlan\d+$/i.test(port);
}

function findDeviceRef(net: Network, idOrName: string) {
  return net.devices.get(idOrName) ?? [...net.devices.values()].find((d) => d.name === idOrName) ?? null;
}

/**
 * Validates that every device and physical port referenced by a custom lab's checks
 * exists on the target network. Virtual subinterfaces, SVIs, and unbuilt linkPresent
 * endpoints remain allowed so exercises can ask learners to build them.
 */
export function validateLabCheckReferences(
  checks: LabCheck[],
  network: Network,
): { index: number; message: string }[] {
  const errors: { index: number; message: string }[] = [];
  const pushErr = (index: number, message: string) => errors.push({ index, message });

  checks.forEach((c, index) => {
    switch (c.check) {
      case 'interfaceIPv4':
      case 'interfaceUp': {
        const dev = findDeviceRef(network, c.device);
        if (!dev) {
          pushErr(index, `Check #${index + 1}: device "${c.device}" does not exist.`);
        } else if (!isVirtualInterfaceName(c.port) && !dev.getInterface(c.port)) {
          pushErr(index, `Check #${index + 1}: port "${c.port}" does not exist on ${dev.name}.`);
        }
        break;
      }
      case 'linkPresent': {
        const aDev = findDeviceRef(network, c.link.a.device);
        const bDev = findDeviceRef(network, c.link.b.device);
        if (!aDev) pushErr(index, `Check #${index + 1}: device "${c.link.a.device}" does not exist.`);
        else if (!aDev.getInterface(c.link.a.port)) {
          pushErr(index, `Check #${index + 1}: port "${c.link.a.port}" does not exist on ${aDev.name}.`);
        }
        if (!bDev) pushErr(index, `Check #${index + 1}: device "${c.link.b.device}" does not exist.`);
        else if (!bDev.getInterface(c.link.b.port)) {
          pushErr(index, `Check #${index + 1}: port "${c.link.b.port}" does not exist on ${bDev.name}.`);
        }
        break;
      }
      case 'gateway':
      case 'routePresent':
      case 'dhcpEnabled':
      case 'dynamicRoute':
      case 'ospfNeighbors':
      case 'aclRulePresent':
      case 'ipv6RoutingEnabled':
      case 'subinterface': {
        const dev = findDeviceRef(network, c.device);
        if (!(dev instanceof IpDevice)) {
          pushErr(index, `Check #${index + 1}: IP device "${c.device}" does not exist.`);
        }
        break;
      }
      case 'ipInRange': {
        const dev = findDeviceRef(network, c.device);
        if (!dev) {
          pushErr(index, `Check #${index + 1}: device "${c.device}" does not exist.`);
        } else if (!dev.getInterface(c.port)) {
          pushErr(index, `Check #${index + 1}: port "${c.port}" does not exist on ${dev.name}.`);
        }
        if (c.leaseFrom && !(findDeviceRef(network, c.leaseFrom) instanceof IpDevice)) {
          pushErr(index, `Check #${index + 1}: DHCP server "${c.leaseFrom}" does not exist.`);
        }
        break;
      }
      case 'natEnabled': {
        const dev = findDeviceRef(network, c.device);
        if (!(dev instanceof IpDevice)) {
          pushErr(index, `Check #${index + 1}: IP device "${c.device}" does not exist.`);
        } else if (!dev.getInterface(c.outIface)) {
          pushErr(index, `Check #${index + 1}: port "${c.outIface}" does not exist on ${dev.name}.`);
        }
        if (c.source && !(findDeviceRef(network, c.source) instanceof IpDevice)) {
          pushErr(index, `Check #${index + 1}: source device "${c.source}" does not exist.`);
        }
        if (c.destination && !(findDeviceRef(network, c.destination) instanceof IpDevice)) {
          pushErr(index, `Check #${index + 1}: destination device "${c.destination}" does not exist.`);
        }
        break;
      }
      case 'ping':
      case 'ping6':
      case 'coldArpExchange':
      case 'ndpExchange':
      case 'tracerouteHops': {
        if (!(findDeviceRef(network, c.source) instanceof IpDevice)) {
          pushErr(index, `Check #${index + 1}: source device "${c.source}" does not exist.`);
        }
        if (!(findDeviceRef(network, c.destination) instanceof IpDevice)) {
          pushErr(index, `Check #${index + 1}: destination device "${c.destination}" does not exist.`);
        }
        break;
      }
      case 'dnsResolve':
      case 'httpGetCheck': {
        if (!(findDeviceRef(network, c.source) instanceof IpDevice)) {
          pushErr(index, `Check #${index + 1}: source device "${c.source}" does not exist.`);
        }
        break;
      }
      case 'ospfFailover': {
        if (!(findDeviceRef(network, c.router) instanceof IpDevice)) {
          pushErr(index, `Check #${index + 1}: router "${c.router}" does not exist.`);
        }
        if (!(findDeviceRef(network, c.source) instanceof IpDevice)) {
          pushErr(index, `Check #${index + 1}: source "${c.source}" does not exist.`);
        }
        if (!(findDeviceRef(network, c.destination) instanceof IpDevice)) {
          pushErr(index, `Check #${index + 1}: destination "${c.destination}" does not exist.`);
        }
        break;
      }
      case 'switchPortVlan':
      case 'portSecurity': {
        const dev = findDeviceRef(network, c.device);
        if (!(dev instanceof SwitchDevice)) {
          pushErr(index, `Check #${index + 1}: switch "${c.device}" does not exist.`);
        } else if (!dev.getInterface(c.port)) {
          pushErr(index, `Check #${index + 1}: port "${c.port}" does not exist on ${dev.name}.`);
        }
        break;
      }
      case 'vlanIsolation': {
        if (!(findDeviceRef(network, c.source) instanceof IpDevice)) {
          pushErr(index, `Check #${index + 1}: source "${c.source}" does not exist.`);
        }
        if (!(findDeviceRef(network, c.target) instanceof IpDevice)) {
          pushErr(index, `Check #${index + 1}: target "${c.target}" does not exist.`);
        }
        const sw = findDeviceRef(network, c.switchDevice);
        if (!(sw instanceof SwitchDevice)) {
          pushErr(index, `Check #${index + 1}: switch "${c.switchDevice}" does not exist.`);
        } else if (!sw.getInterface(c.targetPort)) {
          pushErr(index, `Check #${index + 1}: port "${c.targetPort}" does not exist on ${sw.name}.`);
        }
        break;
      }
      case 'stpRoot': {
        if (!(findDeviceRef(network, c.device) instanceof SwitchDevice)) {
          pushErr(index, `Check #${index + 1}: switch "${c.device}" does not exist.`);
        }
        break;
      }
      case 'wifiAssociated': {
        if (!findDeviceRef(network, c.client)) {
          pushErr(index, `Check #${index + 1}: client "${c.client}" does not exist.`);
        }
        if (!(findDeviceRef(network, c.ap) instanceof ApDevice)) {
          pushErr(index, `Check #${index + 1}: AP "${c.ap}" does not exist.`);
        }
        break;
      }
      case 'l3RoutingEnabled':
      case 'sviIPv4': {
        if (!(findDeviceRef(network, c.device) instanceof L3SwitchDevice)) {
          pushErr(index, `Check #${index + 1}: Layer 3 switch "${c.device}" does not exist.`);
        }
        break;
      }
      case 'stpConverged':
        break;
    }
  });

  return errors;
}
