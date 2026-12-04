import { IpDevice, ipToString, parseAndRestoreProject, type Network, type SaveFile } from '../engine';
import type { CustomLabFile, LabCheck, LabDefinition } from '../labs';

const MAX_LAB_JSON_CHARS = 1_000_000;
const CUSTOM_ID_RE = /^[A-Za-z0-9_-]{2,40}$/;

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
        isNonEmptyString(c.ssid, 64)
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
      return isNonEmptyString(c.device, 40) && isNonEmptyString(c.outIface, 24);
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

export function parseCustomLabJson(rawText: string): {
  file: CustomLabFile;
  lab: LabDefinition;
  network: Network;
  positions: Record<string, { x: number; y: number }>;
} {
  if (typeof rawText !== 'string' || rawText.length > MAX_LAB_JSON_CHARS) {
    throw new Error('Custom lab JSON exceeds 1 MB limit');
  }
  let raw: unknown;
  try {
    raw = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid custom lab JSON syntax');
  }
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
  const restored = parseAndRestoreProject(JSON.stringify(obj.project));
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
    project: restored.save,
  };
  return {
    file,
    lab: customLabToDefinition(file),
    network: restored.network,
    positions: restored.positions,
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
