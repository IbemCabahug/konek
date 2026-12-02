import { describe, expect, it } from 'vitest';
import { serializeNetwork } from '../src/engine';
import { buildBaseTopology } from '../src/labs';
import { exportProjectJson, importProjectJson } from '../src/storage';

describe('Project JSON export and strict import validation', () => {
  it('round-trips Topology B and rejects malformed, oversized, or looping JSON', () => {
    const { network, positions } = buildBaseTopology('B');
    const json = exportProjectJson(serializeNetwork(network, positions));
    const imported = importProjectJson(json);
    expect(imported.network.devices.size).toBe(5);
    expect(imported.positions.R1).toEqual({ x: 160, y: 40 });

    expect(() => importProjectJson('{bad json')).toThrow();
    expect(() => importProjectJson(JSON.stringify({ app: 'other', schemaVersion: 1 }))).toThrow();
    expect(() => importProjectJson('a'.repeat(1_048_577))).toThrow();

    // L2 loop inside imported JSON is rejected cleanly
    const loopSave = {
      app: 'konek',
      schemaVersion: 1,
      devices: [
        { id: 'S1', kind: 'switch', name: 'S1', x: 0, y: 0, forwarding: false, ifaces: [], routes: [] },
        { id: 'S2', kind: 'switch', name: 'S2', x: 100, y: 0, forwarding: false, ifaces: [], routes: [] },
      ],
      links: [
        { id: 'L1', a: ['S1', 'p1'], b: ['S2', 'p1'] },
        { id: 'L2', a: ['S1', 'p2'], b: ['S2', 'p2'] },
      ],
    };
    expect(() => importProjectJson(JSON.stringify(loopSave))).toThrow(/L2 loop rejected/i);
  });

  it('rejects prototype pollution keys, excessive entity counts, and malformed service configs', () => {
    const protoPayload = JSON.stringify({
      app: 'konek',
      schemaVersion: 1,
      devices: [
        { id: '__proto__', kind: 'host', name: 'Bad', x: 1, y: 2, forwarding: false, ifaces: [], routes: [] },
      ],
      links: [],
    });
    expect(() => importProjectJson(protoPayload)).toThrow(/Invalid device entry/);
    expect(({} as Record<string, unknown>).x).toBeUndefined();

    const ctorPayload = JSON.stringify({
      app: 'konek',
      schemaVersion: 1,
      devices: [
        { id: 'constructor', kind: 'host', name: 'Bad', x: 1, y: 2, forwarding: false, ifaces: [], routes: [] },
      ],
      links: [],
    });
    expect(() => importProjectJson(ctorPayload)).toThrow(/Invalid device entry/);

    const tooManyDevices = {
      app: 'konek',
      schemaVersion: 1,
      devices: Array.from({ length: 201 }, (_, i) => ({
        id: `H${i}`,
        kind: 'host',
        name: `H${i}`,
        x: 0,
        y: 0,
        forwarding: false,
        ifaces: [],
        routes: [],
      })),
      links: [],
    };
    expect(() => importProjectJson(JSON.stringify(tooManyDevices))).toThrow(/maximum 200 devices/);

    const badHttp = {
      app: 'konek',
      schemaVersion: 1,
      devices: [
        {
          id: 'SRV1',
          kind: 'server',
          name: 'SRV1',
          x: 0,
          y: 0,
          forwarding: false,
          ifaces: [],
          routes: [],
          httpServer: { enabled: true, port: 99999, body: 'hi' },
        },
      ],
      links: [],
    };
    expect(() => importProjectJson(JSON.stringify(badHttp))).toThrow(/Invalid HTTP server config/);
  });
});
