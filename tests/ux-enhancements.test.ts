import { describe, expect, it } from 'vitest';
import {
  ApDevice,
  Host,
  SwitchDevice,
  createDevice,
  Network,
  parseIp,
} from '../src/engine';
import { COURSE_MODULES, findNextUnfinishedLesson, type LabProgressRecord } from '../src/labs';
import { networkConfigFingerprint } from '../src/app/labState';
import { selectDefaultPortPair, validatePortPair } from '../src/app/portPicker';

const ip = (s: string) => parseIp(s)!;

describe('UX enhancements helpers (Tracks A2, A4, B2)', () => {
  it('networkConfigFingerprint ignores position-only changes but detects real config/link edits', () => {
    const net = new Network();
    const h1 = createDevice(net, 'host', { id: 'H1', name: 'H1' }) as Host;
    createDevice(net, 'host', { id: 'H2', name: 'H2' });

    const baseFp = networkConfigFingerprint(net);
    expect(networkConfigFingerprint(net)).toBe(baseFp);

    // Configuring an IPv4 address changes the fingerprint
    h1.setIp('eth0', ip('192.168.1.10'), 24);
    const ipFp = networkConfigFingerprint(net);
    expect(ipFp).not.toBe(baseFp);

    // Connecting a link changes the fingerprint
    const link = net.connect('H1', 'H2');
    const linkFp = networkConfigFingerprint(net);
    expect(linkFp).not.toBe(ipFp);

    // Reverting link and IP returns exact original fingerprint (Undo parity)
    net.disconnect(link.id);
    h1.setIp('eth0', null);
    expect(networkConfigFingerprint(net)).toBe(baseFp);
  });

  it('findNextUnfinishedLesson respects trackFilter and returns null when a track is complete', () => {
    const emptyProgress: Record<string, LabProgressRecord> = {};
    expect(findNextUnfinishedLesson(COURSE_MODULES, emptyProgress, 'all')?.labId).toBe('B01');
    expect(findNextUnfinishedLesson(COURSE_MODULES, emptyProgress, 'learning')?.labId).toBe('B01');
    expect(findNextUnfinishedLesson(COURSE_MODULES, emptyProgress, 'troubleshooting')?.labId).toBe('L02');

    const partial: Record<string, LabProgressRecord> = {
      B01: { labId: 'B01', completed: true, completedAt: 1, passedChecks: 3, totalChecks: 3 },
      B02: { labId: 'B02', completed: true, completedAt: 2, passedChecks: 3, totalChecks: 3 },
    };
    expect(findNextUnfinishedLesson(COURSE_MODULES, partial, 'all')?.labId).toBe('B03');

    const allDone: Record<string, LabProgressRecord> = {};
    for (const mod of COURSE_MODULES) {
      for (const l of mod.lessons) {
        if (l.labId) {
          allDone[l.labId] = {
            labId: l.labId,
            completed: true,
            completedAt: 10,
            passedChecks: 1,
            totalChecks: 1,
          };
        }
      }
    }
    expect(findNextUnfinishedLesson(COURSE_MODULES, allDone, 'all')).toBeNull();
    expect(findNextUnfinishedLesson(COURSE_MODULES, allDone, 'troubleshooting')).toBeNull();
  });

  it('selectDefaultPortPair & validatePortPair prefer compatible media and reject invalid links', () => {
    const net = new Network();
    const h1 = createDevice(net, 'host', { id: 'H1', name: 'H1' }) as Host;
    const h2 = createDevice(net, 'host', { id: 'H2', name: 'H2' }) as Host;
    const sw = createDevice(net, 'switch', { id: 'S1', name: 'S1' }) as SwitchDevice;
    const ap = createDevice(net, 'ap', { id: 'AP1', name: 'AP1' }) as ApDevice;

    // Host <-> Switch chooses free Ethernet pair
    const hsPair = selectDefaultPortPair(h1, sw);
    expect(hsPair).toEqual({ aPort: 'eth0', bPort: 'p1' });
    expect(validatePortPair(h1, sw, hsPair.aPort, hsPair.bPort).ok).toBe(true);

    // Host <-> AP prefers Wi-Fi pair
    const apHostPair = selectDefaultPortPair(h1, ap);
    expect(apHostPair).toEqual({ aPort: 'wlan0', bPort: 'wlan1' });
    expect(validatePortPair(h1, ap, apHostPair.aPort, apHostPair.bPort).ok).toBe(true);

    // AP <-> Switch falls back cleanly to AP's Ethernet uplink port (eth0 <-> p1)
    const apSwPair = selectDefaultPortPair(ap, sw);
    expect(apSwPair).toEqual({ aPort: 'eth0', bPort: 'p1' });
    expect(validatePortPair(ap, sw, apSwPair.aPort, apSwPair.bPort).ok).toBe(true);

    // Mismatched media rejected with explanation
    const mismatch = validatePortPair(h1, sw, 'wlan0', 'p1');
    expect(mismatch.ok).toBe(false);
    expect(mismatch.error).toMatch(/ETH|Ethernet/i);

    // Wi-Fi between two hosts (no AP) rejected
    const wifiNoAp = validatePortPair(h1, h2, 'wlan0', 'wlan0');
    expect(wifiNoAp.ok).toBe(false);
    expect(wifiNoAp.error).toMatch(/Access Point/i);

    // Connected port flagged cleanly as already connected
    net.connect('H1', 'S1', { aIface: 'eth0', bIface: 'p1' });
    const occupied = validatePortPair(h1, h2, 'eth0', 'eth0');
    expect(occupied.ok).toBe(false);
    expect(occupied.error).toMatch(/already connected/i);
  });
});
