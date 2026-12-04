import { parseIp, parsePrefixLength } from './ip';

export type U128 = bigint;

const MASK_128 = (1n << 128n) - 1n;

export function parseIpv6(raw: string): U128 | null {
  let s = raw.trim().toLowerCase();
  if (!s || s.includes(':::')) return null;
  if (s.includes('.')) {
    const colon = s.lastIndexOf(':');
    const tail = s.slice(colon + 1);
    if (colon < 0 || !/^[0-9.]+$/.test(tail)) return null;
    const ipv4 = parseIp(tail);
    if (ipv4 === null) return null;
    s = `${s.slice(0, colon + 1)}${(ipv4 >>> 16).toString(16)}:${(ipv4 & 0xffff).toString(16)}`;
  }
  const dbl = s.split('::');
  if (dbl.length > 2) return null;

  const parseGroups = (part: string): number[] | null => {
    if (!part) return [];
    const tokens = part.split(':');
    const out: number[] = [];
    for (const tok of tokens) {
      if (!/^[0-9a-f]{1,4}$/.test(tok)) return null;
      out.push(parseInt(tok, 16));
    }
    return out;
  };

  let groups: number[] = [];
  if (dbl.length === 1) {
    const g = parseGroups(dbl[0]);
    if (!g || g.length !== 8) return null;
    groups = g;
  } else {
    const left = parseGroups(dbl[0]);
    const right = parseGroups(dbl[1]);
    if (!left || !right) return null;
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    groups = [...left, ...Array<number>(missing).fill(0), ...right];
  }

  let acc = 0n;
  for (const g of groups) {
    acc = (acc << 16n) | BigInt(g);
  }
  return acc;
}

export function ipv6ToString(n: U128): string {
  const v = n & MASK_128;
  const groups: number[] = [];
  for (let i = 7; i >= 0; i--) {
    groups.push(Number((v >> BigInt(i * 16)) & 0xffffn));
  }

  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;
  for (let i = 0; i < 8; i++) {
    if (groups[i] === 0) {
      if (curStart < 0) {
        curStart = i;
        curLen = 1;
      } else {
        curLen++;
      }
      if (curLen > bestLen) {
        bestStart = curStart;
        bestLen = curLen;
      }
    } else {
      curStart = -1;
      curLen = 0;
    }
  }
  if (bestLen < 2) bestStart = -1;

  if (bestStart < 0) {
    return groups.map((g) => g.toString(16)).join(':');
  }
  const left = groups
    .slice(0, bestStart)
    .map((g) => g.toString(16))
    .join(':');
  const right = groups
    .slice(bestStart + bestLen)
    .map((g) => g.toString(16))
    .join(':');
  return `${left}::${right}`;
}

export function ipv6NetworkOf(addr: U128, prefix: number): U128 {
  if (prefix <= 0) return 0n;
  if (prefix >= 128) return addr & MASK_128;
  const shift = BigInt(128 - prefix);
  return ((addr >> shift) << shift) & MASK_128;
}

export function parseIpv6Cidr(raw: string): { addr: U128; prefix: number } | null {
  const s = raw.trim();
  const slash = s.indexOf('/');
  if (slash <= 0) return null;
  const addr = parseIpv6(s.slice(0, slash));
  const prefix = parsePrefixLength(s.slice(slash + 1), 128);
  if (addr === null || prefix === null) return null;
  return { addr, prefix };
}

export function isIpv6Multicast(addr: U128): boolean {
  return addr >> 120n === 0xffn;
}

export function solicitedNodeMulticast(addr: U128): U128 {
  return 0xff0200000000000000000001ff000000n | (addr & 0xffffffn);
}

export function ipv6MulticastMac(addr: U128): string {
  const last32 = (addr & 0xffffffffn).toString(16).padStart(8, '0');
  return `33:33:${last32.slice(0, 2)}:${last32.slice(2, 4)}:${last32.slice(4, 6)}:${last32.slice(6)}`;
}

export function ipv6CidrToString(addr: U128, prefix: number): string {
  return `${ipv6ToString(addr)}/${prefix}`;
}

export function linkLocalFromMac(mac: string): U128 {
  const hex = mac.replace(/[^0-9a-f]/gi, '').padEnd(12, '0').slice(0, 12);
  const b0 = parseInt(hex.slice(0, 2), 16) ^ 0x02;
  const b1 = parseInt(hex.slice(2, 4), 16);
  const b2 = parseInt(hex.slice(4, 6), 16);
  const b3 = parseInt(hex.slice(6, 8), 16);
  const b4 = parseInt(hex.slice(8, 10), 16);
  const b5 = parseInt(hex.slice(10, 12), 16);
  const iid =
    (BigInt((b0 << 8) | b1) << 48n) |
    (BigInt((b2 << 8) | 0xff) << 32n) |
    (BigInt((0xfe << 8) | b3) << 16n) |
    BigInt((b4 << 8) | b5);
  return (0xfe80n << 112n) | iid;
}
