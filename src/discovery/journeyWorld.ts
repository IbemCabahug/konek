import { createDevice, IpDevice, parseIp, SwitchDevice } from '../engine';
import { buildBaseTopology } from '../labs/catalog';
import type { Mission } from './missions';
import { probe, type Trip } from './probe';
import type { CaseId, Scene } from './scenes';

export type JourneyId = 'D16' | 'D17' | 'D18' | 'D19' | 'D20';

export const journeyMissions: Record<JourneyId, Mission> = {
  D16: {
    title: 'Ask the room',
    story: 'A computer knows the IP address it wants. It still needs to find who answers to that address nearby.',
    prediction: 'Will the computer have to ask for the address again right away?',
    question: 'What did the first address question find?',
    answers: [
      { id: 'speed', text: 'The speed of the cable.', feedback: 'Read what the reply gave us. It carried an address.' },
      { id: 'mac', text: 'The nearby device’s MAC address.', feedback: 'ARP matches a nearby IP address to an address used on the local link.' },
      { id: 'page', text: 'The name of a website.', feedback: 'The question asked about an IP address on this network.' },
    ],
    correct: 'mac',
    clues: ['Look at the address events from both tests.', 'Find the question in the first test and the saved address in the second.', 'The first test had to ask. The second already knew the answer.'],
    bridge: 'Watch the address question run through a switch in the next lab.',
    lab: 'L01',
  },
  D17: {
    title: 'Two kinds of address',
    story: 'One address is where a message should end up. Another helps a device pass it along the local network.',
    prediction: 'Will the IP address and the local link address look alike?',
    question: 'What does the computer use the MAC address for?',
    answers: [
      { id: 'site', text: 'Searching for a website name.', feedback: 'The lookup was for delivery on this link. Website names use a separate service.' },
      { id: 'link', text: 'Delivering a frame on the local network.', feedback: 'A frame carries the message on a local link and includes MAC addresses.' },
      { id: 'ip', text: 'Replacing its own IP address.', feedback: 'The computers kept their IP addresses during the test.' },
    ],
    correct: 'link',
    clues: ['Find the answer to the address question.', 'Compare the IP and MAC in the reply.', 'Match the MAC address in the reply to the address on the frame.'],
    bridge: 'Use what you found to read the address records in the lab.',
    lab: 'L01',
  },
  D18: {
    title: 'The message and its frame',
    story: 'A router sends a packet on another network. Look at the packet’s destination and the next local address on each side.',
    prediction: 'Will the packet keep the same destination IP on both sides of this router?',
    question: 'What did the router change for the next network?',
    answers: [
      { id: 'target', text: 'The packet’s destination IP.', feedback: 'The forwarding record still points to the far computer’s IP.' },
      { id: 'frame', text: 'The local frame used for delivery.', feedback: 'A new frame can carry the same packet destination on the next link.' },
      { id: 'name', text: 'The far computer’s name.', feedback: 'The name stayed the same throughout the trip.' },
    ],
    correct: 'frame',
    clues: ['Compare the two destination IP lines.', 'Each local network uses its own next address.', 'The frame addresses change. The destination IP stays the same in this trip.'],
    bridge: 'Open the packet inspector and compare the Ethernet and IP layers.',
    lab: 'B02',
  },
  D19: {
    title: 'Follow the message',
    story: 'Follow a test message from its sender to the far computer. The reply makes the return trip.',
    prediction: 'Will this message pass through a router?',
    question: 'Which evidence shows that the test worked?',
    answers: [
      { id: 'send', text: 'The sender started a trip.', feedback: 'Starting a trip only confirms that the sender tried.' },
      { id: 'switch', text: 'One switch received a frame.', feedback: 'The switch receiving a frame confirms one step in the path.' },
      { id: 'return', text: 'A reply returned to the sender.', feedback: 'A successful ping shows that the request reached the target and its reply made it back.' },
    ],
    correct: 'return',
    clues: ['Play the recorded trip and look for the test message.', 'Read the outward test rows before the reply.', 'Copy the outward device order from the recorded evidence.'],
    bridge: 'Compare this route with the numbered hops in a traceroute lab.',
    lab: 'L08',
  },
  D20: {
    title: 'Deliver the school message',
    story: 'One classroom can still talk nearby, and a message for another classroom gets stuck. Keep the good connections and repair the broken route.',
    prediction: 'Could the nearby test still work when the far test fails?',
    question: 'Why did we check both the near and the far trip after the repair?',
    answers: [
      { id: 'speed', text: 'To make the router work faster.', feedback: 'Each test checked whether its own trip worked.' },
      { id: 'both', text: 'To check the repair and the connection that already worked.', feedback: 'The repair fixed one path and kept the other working.' },
      { id: 'all', text: 'To prove every device in the school works.', feedback: 'The results tell us about the two paths we tested.' },
    ],
    correct: 'both',
    clues: ['Compare the nearby test with the far test.', 'Look for an unplugged cable between a switch and the router.', 'Reconnect the loose cable, test both trips, then check the router record.'],
    bridge: 'Try another fault and use a working connection to narrow down the problem.',
    lab: 'L05',
  },
};

interface JourneyLink {
  id: string;
  a: string;
  b: string;
  aPort: string;
  bPort: string;
  connected: boolean;
}

export interface JourneyScene {
  id: JourneyId;
  scene: Scene;
  from: string;
  to: string;
  nearby: string;
  links: JourneyLink[];
  addresses: Record<string, string>;
  cachedFirst: boolean;
}

export function buildJourney(id: JourneyId, variant: CaseId, variation = 0): JourneyScene {
  const { network } = buildBaseTopology('B');
  const caseIndex = { guided: 0, a: 1, b: 2, review: 3 }[variant];
  const index = (caseIndex + variation) % 4;
  const hosts = ['H1', 'H3', 'H2', 'H4'];
  const names = {
    H1: 'Mia', H2: 'Lina', H3: 'Carlo', H4: 'Jo',
    S1: 'Classroom switch', S2: 'Library switch', R1: 'Router',
  };
  const addresses: Record<string, string> = {};
  hosts.forEach((host, i) => {
    const room = i < 2 ? 1 : 2;
    const original = network.devices.get(host);
    const pc = (original ?? createDevice(network, 'host', { id: host, name: host })) as IpDevice;
    const address = '192.168.' + room + '0.' + (20 + (i % 2) * 10 + ((caseIndex * 2 + variation) % 50));
    pc.setIp('eth0', parseIp(address)!, 24);
    addresses[host] = address;
    if (!original) {
      network.connect(host, 'S' + room);
      pc.addRoute(0, 0, parseIp('192.168.' + room + '0.1')!);
    }
  });
  const from = hosts[index];
  const nearby = hosts[index ^ 1];
  const to = id === 'D16' || id === 'D17' ? nearby : hosts[index ^ 2];
  const links = [...network.links.values()]
    .filter((link) => link.a.device.id === 'R1' || link.b.device.id === 'R1')
    .map((link) => ({
      id: link.id, a: link.a.device.id, b: link.b.device.id,
      aPort: link.a.name, bPort: link.b.name, connected: true,
    }));
  if (id === 'D20') {
    const cut = links[(caseIndex + variation) % links.length];
    network.disconnect(cut.id);
    cut.connected = false;
  }
  const scene: Scene = { id, variant, network, names, revision: 0, goals: [[from, to]], allowed: [] };
  return { id, scene, from, to, nearby, links, addresses, cachedFirst: id === 'D16' && index % 2 === 1 };
}

export function repairJourney(journey: JourneyScene, id: string): boolean {
  const link = journey.links.find((candidate) => candidate.id === id);
  if (journey.id !== 'D20' || !link || link.connected) return false;
  journey.scene.network.connect(link.a, link.b, { id, aIface: link.aPort, bIface: link.bPort });
  link.connected = true;
  journey.scene.revision++;
  return true;
}

interface JourneyResult {
  trip: Trip;
  second?: Trip;
  control?: Trip;
}

export function runJourney({ id, scene, from, to, nearby, cachedFirst }: JourneyScene): JourneyResult {
  const clearAddresses = () => {
    for (const device of scene.network.devices.values()) {
      if (device instanceof IpDevice || device instanceof SwitchDevice) device.clearDynamicState();
    }
  };
  clearAddresses();
  if (cachedFirst) probe(scene, from, to);
  const trip = probe(scene, from, to);
  if (cachedFirst) clearAddresses();
  if (id === 'D16') return { trip, second: probe(scene, from, to) };
  if (id === 'D20') return { trip, control: probe(scene, from, nearby) };
  return { trip };
}

interface JourneyEvidence {
  records: string[];
  checks: { question: string; options: string[]; correct: string; retry: string }[];
}

export function readJourney(journey: JourneyScene, result: JourneyResult): JourneyEvidence | null {
  const { id, scene, from, to } = journey;
  const { trip, second, control } = result;
  if (!trip.result.ok || trip.interrupted || trip.revision !== scene.revision) return null;
  const request = trip.events.find((event) => event.deviceId === from && event.action === 'arp-request');
  const reply = trip.events.find((event) =>
    event.action === 'arp-reply' && event.srcIp === request?.dstIp && event.dstMac === request?.srcMac,
  );
  const names = scene.names;

  if (id === 'D16') {
    if (!second?.result.ok || second.interrupted || second.revision !== scene.revision) return null;
    const cold = journey.cachedFirst ? second : trip;
    const warm = journey.cachedFirst ? trip : second;
    const asked = cold.events.find((event) => event.deviceId === from && event.action === 'arp-request');
    const answered = cold.events.find((event) =>
      event.action === 'arp-reply' && event.srcIp === asked?.dstIp && event.dstMac === asked?.srcMac,
    );
    const saved = warm.events.some((event) => event.deviceId === from && event.action === 'arp-hit');
    if (!asked || !answered || !saved) return null;
    const askRecord = names[from] + ' asked who has ' + asked.dstIp + '. ' + names[answered.deviceId] + ' answered.';
    const savedRecord = names[from] + ' used the saved address. No address question was sent.';
    return {
      records: [
        'First test · ' + (journey.cachedFirst ? savedRecord : askRecord),
        'Second test · ' + (journey.cachedFirst ? askRecord : savedRecord),
      ],
      checks: [{
        question: 'Which test asked the room for an address?',
        options: ['First test', 'Second test', 'Both tests'],
        correct: journey.cachedFirst ? 'Second test' : 'First test',
        retry: 'Find the test with an address question in the records.',
      }],
    };
  }

  if (id === 'D17') {
    const recipient = reply?.srcMac;
    const sender = request?.srcMac;
    if (!recipient || !sender || sender === recipient) return null;
    const ip = journey.addresses[to];
    return {
      records: [
        names[from] + ' asked for the owner of IP ' + ip + '.',
        names[to] + ' answered with MAC ' + recipient + '.',
        names[from] + ' sent the test from MAC ' + sender + '.',
      ],
      checks: [{
        question: 'Which address did the answer give for the target?',
        options: [recipient, sender, ip].sort(),
        correct: recipient,
        retry: 'Match the address in the reply from ' + names[to] + '.',
      }],
    };
  }

  const router = trip.events.find((event) =>
    event.deviceId === 'R1' && event.protocol === 'ipv4' && event.action === 'forward' &&
    event.dstIp === journey.addresses[to],
  );
  if (!router?.dstIp) return null;
  if (id === 'D18') {
    const exitRequest = trip.events.find((event) => event.deviceId === 'R1' && event.action === 'arp-request');
    const exitReply = trip.events.find((event) =>
      event.action === 'arp-reply' && event.srcIp === exitRequest?.dstIp && event.dstMac === exitRequest?.srcMac,
    );
    if (!reply?.srcMac || !exitReply?.srcMac || !request?.dstIp) return null;
    return {
      records: [
        'To the router · Packet destination IP ' + trip.result.targetIp + ' · Local MAC ' + reply.srcMac,
        'From the router · Packet destination IP ' + router.dstIp + ' · Local MAC ' + exitReply.srcMac,
      ],
      checks: [{
        question: 'Which address stayed with the packet on both sides of the router?',
        options: [request.dstIp, exitReply.srcMac, router.dstIp].sort(),
        correct: router.dstIp,
        retry: 'Read the destination IP on each side of the router.',
      }],
    };
  }

  const steps = trip.transfers.filter((step) => step.kind === 'icmp');
  const farIndex = steps.findIndex((step) => step.toDeviceId === to);
  if (farIndex < 0) return null;
  const outward = steps.slice(0, farIndex + 1);
  const records = steps.map((step, index) =>
    (index <= farIndex ? 'Test · ' : 'Reply · ') + names[step.fromDeviceId] + ' → ' + names[step.toDeviceId],
  );
  if (id === 'D19') {
    const options = outward.map((step) => names[step.toDeviceId]).sort();
    return {
      records,
      checks: outward.map((step) => ({
        question: 'Where did the test go after ' + names[step.fromDeviceId] + '?',
        options,
        correct: names[step.toDeviceId],
        retry: 'Find the outward test row that starts at ' + names[step.fromDeviceId] + '.',
      })),
    };
  }

  if (!control?.result.ok || control.interrupted || control.revision !== scene.revision) return null;
  return {
    records,
    checks: [{
      question: 'Which device carried the successful test between the two networks?',
      options: ['Classroom switch', names[router.deviceId], 'Library switch'],
      correct: names[router.deviceId],
      retry: 'Find the device that passed the test from one switch to the other.',
    }],
  };
}
