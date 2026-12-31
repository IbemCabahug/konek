import { describe, expect, it } from 'vitest';
import { addressMissions, buildAddressCase, runAddressChecks, type AddressMissionId } from '../src/discovery/addressWorld';

const answers: Record<AddressMissionId, (group: number) => string[]> = {
  D11: (group) => [`192.168.${group}.30`],
  D12: () => ['on', 'request'],
  D13: (group) => [`192.168.${group}.1`],
  D14: (group) => [`192.168.${group}.20`, `192.168.${group}.90`],
  D15: (group) => ['on', 'request', `192.168.${group + 1}.1`],
};

describe.each(Object.keys(answers) as AddressMissionId[])('%s Address Detective', (id) => {
  it.each(['guided', 'a', 'b', 'review'] as const)('needs working simulated evidence in %s', (variant) => {
    const scene = buildAddressCase(id, variant, 2);
    const before = runAddressChecks(scene, {});
    expect(before.solved).toBe(false);
    const values = answers[id](scene.group);
    const settings = Object.fromEntries(scene.settings.map((setting, index) => [setting.id, values[index]]));
    const after = runAddressChecks(scene, settings);
    expect(after.solved).toBe(true);
    expect(after.checks.every((check) => check.ok)).toBe(true);
    expect(addressMissions[id].answers.some((answer) => answer.id === addressMissions[id].correct)).toBe(true);
    if (id === 'D12' || id === 'D15') {
      expect(after.dhcpSteps).toEqual(['Request sent', 'Address offered', 'Lease confirmed']);
      expect(runAddressChecks(scene, { ...settings, service: 'off' }).solved).toBe(false);
    }
    if (id === 'D13' || id === 'D15') {
      expect(after.checks[0].hops).toContain('Router');
    }
  });

  it('changes the case between practice, review and assisted retry', () => {
    const cases = [buildAddressCase(id, 'a', 0), buildAddressCase(id, 'b', 0), buildAddressCase(id, 'review', 0), buildAddressCase(id, 'a', 1)];
    expect(new Set(cases.map((scene) => scene.group)).size).toBe(cases.length);
  });
});

it('keeps the nearby control working while the gateway is missing', () => {
  const { checks } = runAddressChecks(buildAddressCase('D13', 'guided', 0), {});
  expect(checks.map(({ ok }) => ok)).toEqual([false, true]);
});

it('shows that turning on DHCP alone does not give the computer a lease', () => {
  const scene = buildAddressCase('D12', 'guided', 0);
  const waiting = runAddressChecks(scene, { service: 'on' });
  expect(waiting.addresses[0].value).toBe('No address');
  expect(waiting.dhcpSteps).toEqual([]);
  expect(waiting.solved).toBe(false);
  const unattendedRequest = runAddressChecks(scene, { lease: 'request' });
  expect(unattendedRequest.dhcpSteps).toEqual(['Request sent']);
  expect(unattendedRequest.solved).toBe(false);
});

it('shows that a DHCP lease cannot fix the return path from the library', () => {
  const scene = buildAddressCase('D15', 'guided', 0);
  const evidence = runAddressChecks(scene, { service: 'on', lease: 'request' });
  expect(evidence.dhcpSteps).toContain('Lease confirmed');
  expect(evidence.checks.map(({ ok }) => ok)).toEqual([false, true]);
  expect(evidence.solved).toBe(false);
});

it('requires the correct room on both sides of a subnet boundary', () => {
  const scene = buildAddressCase('D14', 'guided', 0);
  const group = scene.group;
  expect(runAddressChecks(scene, { local: `192.168.${group}.90`, far: `192.168.${group}.20` }).solved).toBe(false);
  expect(runAddressChecks(scene, { local: `192.168.${group}.20`, far: `192.168.${group}.20` }).solved).toBe(false);
  expect(runAddressChecks(scene, { local: `192.168.${group}.90`, far: `192.168.${group}.90` }).solved).toBe(false);
});
