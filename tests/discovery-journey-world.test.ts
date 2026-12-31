import { describe, expect, it } from 'vitest';
import {
  buildJourney,
  journeyMissions,
  readJourney,
  repairJourney,
  runJourney,
  type JourneyId,
} from '../src/discovery/journeyWorld';

const ids = ['D16', 'D17', 'D18', 'D19', 'D20'] as const;
const cases = ['guided', 'a', 'b', 'review'] as const;

describe.each(ids)('%s recorded message journey', (id: JourneyId) => {
  it.each(cases)('checks real evidence in the %s case', (variant) => {
    const scene = buildJourney(id, variant);
    const result = runJourney(scene);
    expect(journeyMissions[id].answers.some((answer) => answer.id === journeyMissions[id].correct)).toBe(true);
    expect(result.trip.interrupted).toBe(false);
    if (id === 'D20') {
      expect(result.control?.result.ok).toBe(true);
      expect(result.trip.result.ok).toBe(false);
      expect(readJourney(scene, result)).toBeNull();
      const fault = scene.links.find((link) => !link.connected)!;
      const working = scene.links.find((link) => link.connected)!;
      expect(repairJourney(scene, working.id)).toBe(false);
      expect(repairJourney(scene, fault.id)).toBe(true);
      expect(readJourney(scene, result)).toBeNull();
      const repaired = runJourney(scene);
      expect(repaired.control?.result.ok && repaired.trip.result.ok).toBe(true);
      expect(repaired.trip.events.some((event) => event.protocol === 'ipv4' && event.action === 'forward')).toBe(true);
      expect(readJourney(scene, repaired)?.checks).toHaveLength(1);
      return;
    }
    expect(result.trip.result.ok).toBe(true);
    const evidence = readJourney(scene, result)!;
    expect(evidence.checks.length).toBeGreaterThan(0);
    for (const check of evidence.checks) {
      expect(check.options).toContain(check.correct);
      expect(new Set(check.options).size).toBe(check.options.length);
    }
    if (id === 'D16') {
      const [cold, warm] = variant === 'a' || variant === 'review'
        ? [result.second!, result.trip]
        : [result.trip, result.second!];
      expect(cold.events.some((event) => event.action === 'arp-request')).toBe(true);
      expect(warm.events.some((event) => event.action === 'arp-hit')).toBe(true);
      expect(warm.events.some((event) => event.action === 'arp-request')).toBe(false);
      expect(evidence.checks[0].correct).toBe(warm === result.trip ? 'Second test' : 'First test');
    }
    if (id === 'D17' || id === 'D18') {
      expect(result.trip.events.some((event) => event.action === 'arp-reply' && event.srcMac)).toBe(true);
    }
    if (id === 'D19') {
      expect(evidence.checks.map((check) => check.correct)).toHaveLength(4);
      expect(evidence.checks.map((check) => check.correct)).toContain('Router');
    }
  });

  it('changes the task between practice and review cases', () => {
    const first = buildJourney(id, 'a', 0);
    const different = [
      buildJourney(id, 'b', 0),
      buildJourney(id, 'review', 0),
      buildJourney(id, 'a', 1),
    ];
    const signature = (scene: typeof first) =>
      JSON.stringify([scene.from, scene.to, scene.links, runJourney(scene).trip.result.targetIp]);
    expect(new Set([first, ...different].map(signature)).size).toBe(4);
  });
});
