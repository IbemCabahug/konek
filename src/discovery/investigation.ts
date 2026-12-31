import { createDevice, IpDevice, ipToString, parseIp } from '../engine';
import { buildBaseTopology } from '../labs/catalog';
import { probe, type Trip } from './probe';
import type { CaseId, MissionId, Scene } from './scenes';
import type { Mission } from './missions';

export type Row = {
  label: string;
  ok: boolean;
  detail: string;
  trip?: Trip;
  replay?: Pick<Trip, 'to' | 'transfers'>;
};
type Reading = {
  rows: Row[];
  baseline: boolean;
  solved: boolean;
  // Only record history or unlock the next step after every probe has finished.
  commit?: () => void;
};
export type Report = { rows: Row[]; revision: number; interrupted: boolean };
export type Change = { key: string; label: string; apply: () => void; reject?: string };
interface Plan {
  tray?: boolean;
  history?: () => { title: string; lines: string[] }[];
  task: string;
  status(): string[];
  choices(): Change[];
  inspect(): Reading;
  cue(): string;
  clues?: Mission['clues'];
}

// The activity owns one isolated network. Only its latest, uninterrupted
// observation can unlock the explanation, and every edit invalidates it.
export function investigate(scene: Scene, mission: Mission, plan: Plan) {
  let compared = !!plan.tray;
  let proof: Report | undefined;
  let notice = '';
  return {
    scene,
    ...plan,
    clues: plan.clues ?? mission.clues,
    get compared() {
      return compared;
    },
    get notice() {
      return notice;
    },
    edit(key: string) {
      const change = plan.choices().find((c) => c.key === key);
      if (!compared || !change) return false;
      if (change.reject) {
        notice = change.reject;
        return false;
      }
      proof = undefined;
      change.apply();
      scene.revision++;
      notice = 'The setup changed. Test again to see the result.';
      return true;
    },
    test(): Report {
      proof = undefined;
      let stopped = false;
      const previous = scene.network.onTrace;
      scene.network.onTrace = (event) => {
        if (event.action === 'sim-limit') stopped = true;
        previous?.(event);
      };
      let reading: Reading;
      try {
        reading = plan.inspect();
      } finally {
        scene.network.onTrace = previous;
      }
      const { rows, baseline, solved } = reading;
      const interrupted =
        stopped || rows.some((r) => r.trip?.interrupted || (r.trip && r.trip.revision !== scene.revision));
      const report = { rows, revision: scene.revision, interrupted };
      notice = interrupted ? 'The test stopped. Try again.' : '';
      if (!interrupted) {
        reading.commit?.();
        if (!scene.revision && baseline) compared = true;
        if (compared && scene.revision && solved) {
          for (const row of rows) {
            if (row.trip) {
              Object.freeze(row.trip.result);
              Object.freeze(row.trip);
            }
            Object.freeze(row);
          }
          Object.freeze(rows);
          proof = Object.freeze(report);
        }
      }
      return report;
    },
    accept(report: Report) {
      return report === proof && report.revision === scene.revision && !report.interrupted;
    },
  };
}
export type Investigation = ReturnType<typeof investigate>;
export const ip = (s: string) => parseIp(s)!;
export const pc = (s: Scene, id: string) => s.network.devices.get(id) as IpDevice;
export const addr = (s: Scene, id: string) => pc(s, id).getInterface('eth0')!.ip!.addr;
export function setup(
  id: MissionId,
  variant: CaseId,
  base: Parameters<typeof buildBaseTopology>[0],
  names: Scene['names'],
): Scene {
  const { network } = buildBaseTopology(base);
  return { network, id, variant, revision: 0, goals: [], allowed: [], names };
}
export function peer(s: Scene, id: string, sw: string, address: string) {
  const host = createDevice(s.network, 'host', { id, name: id }) as IpDevice;
  host.setIp('eth0', ip(address), 24);
  s.network.connect(id, sw);
  return host;
}
export function ping(s: Scene, from: string, to: string): Row {
  const trip = probe(s, from, to);
  const ok =
    !trip.interrupted &&
    trip.result.protocol === 'ICMP' &&
    trip.result.ok &&
    trip.result.targetIp === ipToString(addr(s, to));
  return {
    label: s.names[from] + ' → ' + s.names[to],
    ok,
    trip,
    detail: trip.interrupted ? 'Interrupted' : ok ? 'Reply' : 'No reply',
  };
}
export function caseNumber(variant: CaseId, variation: number) {
  return variant === 'guided' ? 0 : { a: 1, b: 2, review: 3 }[variant] + variation * 3;
}

export function page(s: Scene, source: string, server: string, expected: string, name?: string): Row[] {
  const client = pc(s, source);
  const target = addr(s, server);
  const rows: Row[] = [];
  const advance = () => s.network.scheduler.advanceTo(s.network.now + 3100);
  if (name) {
    let found: number | undefined;
    if (client.nameserver !== null) {
      client.resolveDns(name, client.nameserver, (response) => {
        if (typeof response === 'number') found = response;
      });
      advance();
    }
    rows.push({
      label: name,
      ok: found === target,
      detail: found === undefined ? 'No address found' : ipToString(found),
    });
    if (found !== target) return rows;
  }
  let ok = false;
  const transfers: Trip['transfers'] = [];
  const previous = s.network.onWireTransfer;
  s.network.onWireTransfer = (hop) => {
    if (hop.kind === 'tcp') transfers.push(hop);
    previous?.(hop);
  };
  try {
    const error = client.httpGet(target, 80, '/', name ?? ipToString(target), 3000, (response) => {
      ok = response.ok && response.status === 200 && response.body === expected;
    });
    if (!error) advance();
  } finally {
    s.network.onWireTransfer = previous;
  }
  rows.push({
    label: s.names[source] + ' → ' + (name ?? ipToString(target)),
    ok,
    detail: ok ? expected : 'Expected page did not open',
    replay: { to: server, transfers },
  });
  return rows;
}
