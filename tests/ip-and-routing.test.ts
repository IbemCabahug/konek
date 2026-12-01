import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  Network,
  RouterDevice,
  SwitchDevice,
  createDevice,
  ipToString,
  isValidHostAddress,
  parseCidr,
  parseIp,
  parseMask,
  prefixToMaskString,
} from '../src/engine';

const ip = (s: string) => parseIp(s)!;

describe('IPv4 parsing, masks, and host validation', () => {
  it('validates IPv4 octets and rejects invalid addresses', () => {
    expect(parseIp('192.168.10.1')).toBe(0xc0a80a01);
    expect(parseIp('255.255.255.255')).toBe(0xffffffff);
    expect(parseIp('0.0.0.0')).toBe(0);
    expect(parseIp('256.1.1.1')).toBeNull();
    expect(parseIp('192.168.1')).toBeNull();
    expect(parseIp('192.168.1.1/24')).toBeNull();
    expect(parseCidr('192.168.10.1/24')).toEqual({ addr: 0xc0a80a01, prefix: 24 });
    expect(parseCidr('192.168.10.1/33')).toBeNull();
    expect(parseCidr('192.168.10.1/255.0.255.0')).toBeNull();
  });

  it('validates contiguous subnet masks and rejects noncontiguous masks', () => {
    expect(parseMask('255.255.255.0')).toBe(24);
    expect(parseMask('255.255.255.252')).toBe(30);
    expect(parseMask('255.255.0.0')).toBe(16);
    expect(parseMask('0.0.0.0')).toBe(0);
    expect(parseMask('255.255.255.255')).toBe(32);
    expect(parseMask('255.0.255.0')).toBeNull();
    expect(parseMask('255.255.128.1')).toBeNull();
    expect(parseMask('256.255.255.0')).toBeNull();
    expect(prefixToMaskString(24)).toBe('255.255.255.0');
    expect(prefixToMaskString(30)).toBe('255.255.255.252');
  });

  it('rejects network and broadcast addresses for <= /30 prefixes', () => {
    expect(isValidHostAddress(ip('192.168.10.0'), 24)).toBe(false);
    expect(isValidHostAddress(ip('192.168.10.255'), 24)).toBe(false);
    expect(isValidHostAddress(ip('192.168.10.1'), 24)).toBe(true);
    expect(isValidHostAddress(ip('10.0.0.0'), 30)).toBe(false);
    expect(isValidHostAddress(ip('10.0.0.3'), 30)).toBe(false);
    expect(isValidHostAddress(ip('10.0.0.1'), 30)).toBe(true);
  });
});

describe('Longest-prefix match & usable routes (route-vectors.json)', () => {
  it('matches all five route-vectors.json entries and skips down interfaces', () => {
    const fixturePath = resolve(process.cwd(), 'validation/fixtures/route-vectors.json');
    const fixture = JSON.parse(readFileSync(fixturePath, 'utf8')) as {
      routes: { network: string; prefix: number; via: string }[];
      vectors: { destination: string; expectedVia: string }[];
    };

    const net = new Network();
    const r = createDevice(net, 'router', { id: 'R1', name: 'R1' }) as RouterDevice;
    const sw = createDevice(net, 'switch', { id: 'S1', name: 'S1' }) as SwitchDevice;
    net.connect(r.id, sw.id, { aIface: 'g0/0', bIface: 'p1' });
    r.setIp('g0/0', ip('10.0.0.254'), 24);

    for (const rt of fixture.routes) {
      expect(r.addRoute(ip(rt.network), rt.prefix, ip(rt.via))).toBeNull();
    }

    for (const v of fixture.vectors) {
      const matched = r.lookupRoute(ip(v.destination));
      expect(matched).not.toBeNull();
      expect(ipToString(matched!.via!)).toBe(v.expectedVia);
    }

    // Disabling interface makes routes using that interface unusable.
    r.getInterface('g0/0')!.up = false;
    expect(r.lookupRoute(ip('172.16.5.9'))).toBeNull();
  });
});
