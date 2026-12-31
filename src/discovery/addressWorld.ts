import {
  createDevice,
  IpDevice,
  ipToString,
  Network,
  parseIp,
  sendSimplePdu,
  type PduResult,
  type WireTransfer,
} from '../engine';
import { runDhcpRenew } from '../engine/dhcp';
import type { Mission } from './missions';
import type { CaseId } from './scenes';

export type AddressMissionId = 'D11' | 'D12' | 'D13' | 'D14' | 'D15';

export const addressMissions: Record<AddressMissionId, Mission & { lab: string }> = {
  D11: {
    title: 'An address of your own',
    story: 'The computers share a switch. The new computer needs its own address in the same group.',
    prediction: 'Can a computer with no address get a reply from its classmate?',
    question: 'Why did the new address work?',
    answers: [
      { id: 'group', text: 'It gave the new computer its own address in the same group.', feedback: 'Each computer has a different address in the group. The switch joins them.' },
      { id: 'first', text: 'The switch always uses the first address I choose.', feedback: 'The choice worked because the address fits the network. Its place in the list made no difference.' },
      { id: 'cable', text: 'Changing an address plugs in a cable.', feedback: 'The cable was already connected. The computer still needed a suitable address.' },
    ],
    correct: 'group',
    clues: [
      'Compare the address choices with the classmate’s address.',
      'In this network, computers in the same group share the first three numbers.',
      'Choose a different final number in the classmate’s address group, then test.',
    ],
    bridge: 'Set the addresses yourself and test the connection.',
    lab: 'B01',
  },
  D12: {
    title: 'Borrow an address',
    story: 'A connected computer can ask a server to lend it an address. That service is called DHCP.',
    prediction: 'Will asking for an address work while the address service is off?',
    question: 'What gave the computer an address?',
    answers: [
      { id: 'cable', text: 'The cable chose a number.', feedback: 'The cable carried the request. The server decided which address to lend.' },
      { id: 'lease', text: 'The DHCP server offered an address and confirmed the loan.', feedback: 'The computer asked for an address and the server confirmed the loan. That loan is called a lease.' },
      { id: 'switch', text: 'The switch gave the same address to every computer.', feedback: 'The switch passed the messages. DHCP loans a separate address to each computer.' },
    ],
    correct: 'lease',
    clues: [
      'Read what happened when the computer tried to get an address.',
      'The computer needs to ask and the server needs to be ready to answer.',
      'Turn the address service on, choose Ask the server, and run the checks.',
    ],
    bridge: 'Set a pool of addresses and let two computers borrow one each.',
    lab: 'L10',
  },
  D13: {
    title: 'The way out',
    story: 'The classroom can talk inside its own network. It also needs a way to send messages to another room.',
    prediction: 'Can two computers in one room talk before they know the way to the other room?',
    question: 'Why did the nearby computer reply before the other room could?',
    answers: [
      { id: 'fast', text: 'A nearby message is too fast for the router to see.', feedback: 'Delivery speed does not decide which path to use. The address group does.' },
      { id: 'share', text: 'The two nearby computers share an address.', feedback: 'They share an address group. Each device still has its own address.' },
      { id: 'exit', text: 'A nearby trip can stay in the room. A distant trip needs the router.', feedback: 'A gateway is the router address a computer uses to send a message outside its network.' },
    ],
    correct: 'exit',
    clues: [
      'Compare the nearby trip and the trip to the other room.',
      'Find the router address in the sender’s room.',
      'Set the gateway to the router’s address on the sender’s side. Test both trips.',
    ],
    bridge: 'Configure the gateways for computers on both sides of a router.',
    lab: 'L03',
  },
  D14: {
    title: 'Two groups of addresses',
    story: 'Two rooms share the beginning of their addresses. A smaller group, called a subnet, gives each room a different range of numbers.',
    prediction: 'Can two addresses that start with the same three numbers belong to different groups?',
    question: 'How did the computers tell which group each address belonged to?',
    answers: [
      { id: 'ranges', text: 'Each room had a range of addresses.', feedback: 'The subnet prefix defines each range. The router connects the two ranges.' },
      { id: 'name', text: 'The computer names decided the groups.', feedback: 'A device name helps you read the diagram. The numbers and prefix determine the group.' },
      { id: 'switch', text: 'Both rooms belonged to one group because their addresses looked alike.', feedback: 'Compare the room ranges. The last number can place a computer in a different group.' },
    ],
    correct: 'ranges',
    clues: [
      'Read the range shown for each room.',
      'Compare the final number of each choice with the room’s range.',
      'Put one computer in each room’s range. Use an address different from the router, then test.',
    ],
    bridge: 'Use the /26 prefix to make two separate address groups.',
    lab: 'B03',
  },
  D15: {
    title: 'Set up the computer lab',
    story: 'Get a newly connected computer an address. Then help it send a message to both a classmate and the library.',
    prediction: 'Will lending the new computer an address also fix a missing gateway on the library computer?',
    question: 'What made both replies possible?',
    answers: [
      { id: 'server', text: 'The address server carried every message between rooms.', feedback: 'DHCP lends addresses. The router carries the messages between networks.' },
      { id: 'both', text: 'DHCP lent an address and the gateways let both rooms send across the router.', feedback: 'An address gets you on the network. The correct gateways let messages and replies travel between networks.' },
      { id: 'only', text: 'Only the sender needed settings. The library could always answer.', feedback: 'The library also needed a gateway so its reply could travel back to the computer lab.' },
    ],
    correct: 'both',
    clues: [
      'Check whether the new computer has an address. Compare the two trips.',
      'Watch for the nearby reply first. If the library cannot reply, check its way back.',
      'Enable DHCP and ask for a lease. Set the library’s gateway to the router on its side. Then test both trips.',
    ],
    bridge: 'Check the address service settings and borrow addresses on multiple computers.',
    lab: 'L10',
  },
};

interface AddressSetting {
  id: string;
  label: string;
  options: { value: string; label: string }[];
  initial?: string;
}

interface AddressCase {
  id: AddressMissionId;
  group: number;
  names: { local: string; far: string; peer: string };
  settings: AddressSetting[];
  notes: string[];
}

const initialGroup = { guided: 0, a: 1, b: 2, review: 3 } satisfies Record<CaseId, number>;
const labels = [
  { local: 'Mia’s computer', far: 'Library computer', peer: 'Carlo’s computer' },
  { local: 'Art computer', far: 'Office computer', peer: 'Drawing computer' },
  { local: 'Music computer', far: 'Hall computer', peer: 'Practice computer' },
  { local: 'Science computer', far: 'Reading computer', peer: 'Lab partner’s computer' },
];

function ip(group: number, end: number) {
  return `192.168.${group}.${end}`;
}

function numberOptions(id: string, label: string, ...values: string[]): AddressSetting {
  return { id, label, options: values.map((value) => ({ value, label: value })) };
}

const dhcpSettings: AddressSetting[] = [
  { id: 'service', label: 'Address service', initial: 'off', options: [{ value: 'off', label: 'Off' }, { value: 'on', label: 'On' }] },
  { id: 'lease', label: 'Computer’s address request', initial: 'wait', options: [{ value: 'wait', label: 'Keep waiting' }, { value: 'request', label: 'Ask the server' }] },
];

export function buildAddressCase(id: AddressMissionId, variant: CaseId, variation: number): AddressCase {
  const index = initialGroup[variant] + (variant === 'guided' ? 0 : variation * 4);
  const group = 20 + ((index * 2) % 200);
  const names = labels[index % labels.length];
  let settings: AddressSetting[] = [];
  let notes: string[] = [];
  const pair = (first: string, second: string) => (index % 2 ? [second, first] : [first, second]);
  switch (id) {
    case 'D11':
      settings = [numberOptions('local', 'Address for ' + names.local, ...pair(ip(group + 1, 30), ip(group, 30)))];
      notes = [names.peer + ' uses ' + ip(group, 10) + '. Both computers are connected to the same switch.'];
      break;
    case 'D12':
      settings = dhcpSettings;
      notes = ['The computer and the address server are connected. The server can lend numbers ' + ip(group, 50) + ' through ' + ip(group, 55) + '.'];
      break;
    case 'D13':
      settings = [numberOptions('gateway', 'Gateway for ' + names.local, ...pair(ip(group, 1), ip(group, 10)))];
      notes = [
        names.local + ' and ' + names.peer + ' share a switch.',
        'Router in this room · ' + ip(group, 1),
        'Classmate in this room · ' + ip(group, 10),
        'Router in the other room · ' + ip(group + 1, 1),
      ];
      break;
    case 'D14':
      settings = [
        numberOptions('local', 'Address for ' + names.local, ...pair(ip(group, 20), ip(group, 90))),
        numberOptions('far', 'Address for ' + names.far, ...pair(ip(group, 20), ip(group, 90))),
      ];
      notes = [
        names.local + ' is in Room A. Its addresses end in a number from 1 through 62.',
        names.far + ' is in Room B. Its addresses end in a number from 65 through 126.',
        'The router already uses ' + ip(group, 1) + ' in Room A and ' + ip(group, 65) + ' in Room B.',
      ];
      break;
    case 'D15':
      settings = [
        ...dhcpSettings,
        numberOptions('gateway', 'Gateway for ' + names.far, ...pair(ip(group, 1), ip(group + 1, 1))),
      ];
      notes = [
        names.local + ' and ' + names.peer + ' are in the computer lab.',
        names.far + ' is in the other room. The router has an address in each room.',
        'Router in the computer lab · ' + ip(group, 1),
        'Router in the other room · ' + ip(group + 1, 1),
      ];
  }
  return { id, group, names, settings, notes };
}

interface AddressCheck {
  label: string;
  ok: boolean;
  hops: string[];
}

export interface AddressEvidence {
  addresses: { name: string; value: string }[];
  dhcpSteps: string[];
  checks: AddressCheck[];
  solved: boolean;
}

export function runAddressChecks(scene: AddressCase, choices: Record<string, string>): AddressEvidence {
  // Each check starts from the learner's current settings. Old leases and
  // address caches can't make a broken setup appear to pass.
  const network = new Network();
  const addDevice = (id: string, kind: 'host' | 'server' | 'router' | 'switch', name: string) =>
    createDevice(network, kind, { id, name });
  const local = addDevice('local', 'host', scene.names.local) as IpDevice;
  const firstSwitch = addDevice('first', 'switch', 'Local switch');
  network.connect(local.id, firstSwitch.id);
  const routed = scene.id === 'D13' || scene.id === 'D14' || scene.id === 'D15';
  const assign = (device: IpDevice, address: string, prefix = 24, iface = 'eth0') =>
    device.setIp(iface, parseIp(address)!, prefix);
  const gateway = (device: IpDevice, address: string) =>
    device.addRoute(0, 0, parseIp(address)!, 'eth0');
  const targets: IpDevice[] = [];
  const hosts = [local];
  const dhcpSteps: string[] = [];
  const { group } = scene;

  if (routed) {
    const far = addDevice('far', 'host', scene.names.far) as IpDevice;
    const router = addDevice('router', 'router', 'Router') as IpDevice;
    const secondSwitch = addDevice('second', 'switch', 'Other room’s switch');
    const subnets = scene.id === 'D14';
    const farRouter = subnets ? ip(group, 65) : ip(group + 1, 1);
    const prefix = subnets ? 26 : 24;
    assign(router, ip(group, 1), prefix, 'g0/0');
    assign(router, farRouter, prefix, 'g0/1');
    network.connect(router.id, firstSwitch.id, { aIface: 'g0/0' });
    network.connect(router.id, secondSwitch.id, { aIface: 'g0/1' });
    network.connect(far.id, secondSwitch.id);
    if (subnets) {
      if (choices.local) assign(local, choices.local, 26);
      if (choices.far) assign(far, choices.far, 26);
      gateway(local, ip(group, 1));
      gateway(far, farRouter);
    } else {
      if (scene.id === 'D13') assign(local, ip(group, 20));
      assign(far, ip(group + 1, 20));
      if (scene.id === 'D13' && choices.gateway) gateway(local, choices.gateway);
      if (scene.id === 'D15' && choices.gateway) gateway(far, choices.gateway);
      if (scene.id === 'D13') gateway(far, farRouter);
    }
    hosts.push(far);
    targets.push(far);
  }

  if (scene.id !== 'D12' && scene.id !== 'D14') {
    const peer = addDevice('peer', 'host', scene.names.peer) as IpDevice;
    assign(peer, ip(group, 10));
    network.connect(peer.id, firstSwitch.id);
    hosts.push(peer);
    targets.push(peer);
  }
  if (scene.id === 'D11' && choices.local) assign(local, choices.local);

  if (scene.id === 'D12' || scene.id === 'D15') {
    const server = addDevice('server', 'server', 'Address server') as IpDevice;
    assign(server, ip(group, 2));
    network.connect(server.id, firstSwitch.id);
    server.dhcpServer = {
      enabled: choices.service === 'on',
      rangeStart: parseIp(ip(group, 50))!,
      rangeEnd: parseIp(ip(group, 55))!,
      router: routed ? parseIp(ip(group, 1)) : null,
      dns: null,
      leases: new Map(),
    };
    if (choices.lease === 'request') {
      runDhcpRenew(local, (message) => {
        if (message.startsWith('DHCPDISCOVER')) dhcpSteps.push('Request sent');
        if (message.startsWith('DHCPOFFER')) dhcpSteps.push('Address offered');
        if (message.startsWith('DHCPACK')) dhcpSteps.push('Lease confirmed');
      }, () => {}, 'eth0');
      network.scheduler.advanceTo(network.now + 2505);
    }
    if (!routed) targets.push(server);
  }

  const checks = targets.map((target): AddressCheck => {
    let result: PduResult | undefined;
    const transfers: WireTransfer[] = [];
    network.onWireTransfer = (wire) => { if (wire.kind === 'icmp') transfers.push(wire); };
    const operation = sendSimplePdu(network, local.id, target.id, (response) => { result = response; });
    if (!result) network.scheduler.advanceTo(network.now + 5000);
    operation.cancel();
    const hops = [];
    for (const wire of transfers) {
      hops.push(network.devices.get(wire.toDeviceId)!.name);
      if (wire.toDeviceId === target.id) break;
    }
    return {
      label: local.name + ' → ' + target.name,
      ok: result?.ok === true,
      hops,
    };
  });
  const addresses = hosts.map((device) => {
    const address = device.getInterface('eth0')?.ip;
    return { name: device.name, value: address ? ipToString(address.addr) : 'No address' };
  });
  return { addresses, dhcpSteps, checks, solved: checks.every((check) => check.ok) };
}
