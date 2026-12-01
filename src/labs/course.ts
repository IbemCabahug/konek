export interface CourseCommandNote {
  cmd: string;
  note: string;
}

export interface CourseLesson {
  id: string;
  code: string;
  title: string;
  durationMin: number;
  mode?: 'learning' | 'troubleshooting';
  summary: string;
  keyPoints: string[];
  commands: CourseCommandNote[];
  labId?: string;
}

export interface CourseModule {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  status: 'available' | 'coming-soon';
  badge: string;
  lessons: CourseLesson[];
}

export const COURSE_MODULES: CourseModule[] = [
  {
    id: 'MOD-1',
    number: 1,
    title: 'Module 1: Network Fundamentals & Static Routing',
    subtitle: 'Ethernet switching, ARP, IPv4 subnets, default gateways, static routes, and Layer 1/2 diagnostics.',
    status: 'available',
    badge: '5 Hands-On Labs',
    lessons: [
      {
        id: '1.1',
        code: '1.1',
        title: 'Ethernet Switching & ARP Resolution',
        durationMin: 3,
        mode: 'learning',
        summary: 'Wire two PCs to a switch, assign same-subnet IPv4 addresses, and observe ARP + MAC learning.',
        keyPoints: [
          'An Ethernet switch learns source MAC addresses on ingress ports and forwards unicast frames out only the learned port.',
          'Before sending an ICMP echo on the same subnet, a host checks its ARP cache and broadcasts an ARP request if unknown.',
          'Same-subnet hosts exchange frames directly at Layer 2 without needing a router or default gateway.',
        ],
        commands: [
          { cmd: 'ipconfig eth0 192.168.10.10/24', note: 'Assign IPv4 address and mask on a PC' },
          { cmd: 'arp -a', note: 'Inspect learned IPv4-to-MAC entries' },
          { cmd: 'ping 192.168.10.20', note: 'Test reachability and trigger ARP/ICMP' },
          { cmd: 'show mac address-table', note: 'View dynamic MAC ports on switch CLI' },
        ],
        labId: 'L01',
      },
      {
        id: '1.2',
        code: '1.2',
        title: 'IPv4 Subnets & Mask Mismatches',
        durationMin: 3,
        mode: 'troubleshooting',
        summary: 'Diagnose why two hosts connected to the same switch cannot reach each other across mismatched subnets.',
        keyPoints: [
          'A host compares network bits (IP & mask) to decide whether a destination is on-link or needs a gateway.',
          'If a host believes the peer is off-subnet and has no default gateway configured, it reports "Network is unreachable" immediately.',
          'Fixing either the IPv4 address or subnet mask restores same-LAN Layer 2 reachability.',
        ],
        commands: [
          { cmd: 'ipconfig', note: 'Check host IPv4 address, mask, and gateway' },
          { cmd: 'ipconfig eth0 192.168.10.20/24', note: 'Move H2 back into 192.168.10.0/24' },
          { cmd: 'ping 192.168.10.10', note: 'Verify bidirectional ICMP echo' },
        ],
        labId: 'L02',
      },
      {
        id: '1.3',
        code: '1.3',
        title: 'Inter-LAN Routing & Default Gateways',
        durationMin: 4,
        mode: 'learning',
        summary: 'Connect two separate IPv4 LANs through one router and configure host default gateways.',
        keyPoints: [
          'Routers separate broadcast domains: ARP stays local to each LAN while routers forward IP packets across interfaces.',
          'Each host needs a default gateway pointing to its local router interface address on the same subnet.',
          'Across a router hop, Layer 2 source/destination MAC headers are rewritten at each link while Layer 3 IPv4 addresses stay end-to-end (TTL decrements by 1).',
        ],
        commands: [
          { cmd: 'enable -> configure terminal', note: 'Enter privileged & global config mode on R1' },
          { cmd: 'interface g0/0', note: 'Select router LAN interface' },
          { cmd: 'ip address 192.168.10.1 255.255.255.0', note: 'Configure router gateway IP' },
          { cmd: 'no shutdown', note: 'Administratively enable the router port' },
          { cmd: 'ipconfig gateway 192.168.10.1', note: 'Set PC default gateway' },
        ],
        labId: 'L03',
      },
      {
        id: '1.4',
        code: '1.4',
        title: 'Static Routes & Two-Way Return Paths',
        durationMin: 4,
        mode: 'learning',
        summary: 'Configure symmetric static routes between two routers so both requests and replies cross transit links.',
        keyPoints: [
          'Routers only know directly connected subnets automatically; remote subnets require static or dynamic routes.',
          'Connectivity is two-way: a request reaching H2 still times out if R2 lacks a return route back to H1.',
          'Routers select the winning route by longest-prefix match (most specific subnet mask wins).',
        ],
        commands: [
          { cmd: 'show ip route', note: 'Inspect connected (C) and static (S) routes' },
          { cmd: 'ip route 192.168.20.0 255.255.255.0 10.0.0.2', note: 'Add static route on R1' },
          { cmd: 'ip route 192.168.10.0 255.255.255.0 10.0.0.1', note: 'Add return static route on R2' },
        ],
        labId: 'L04',
      },
      {
        id: '1.5',
        code: '1.5',
        title: 'Layer 1/2 Interface Fault Diagnosis',
        durationMin: 3,
        mode: 'troubleshooting',
        summary: 'Trace a silent cross-LAN failure using interface status and causal packet drops.',
        keyPoints: [
          'Physical link attachment alone is not enough: an interface with admin state DOWN drops frames and withdraws its connected route.',
          'Inspect both administrative state (up/down) and operational state (link + peer present) with CLI or Inspector.',
          'Bringing an interface up (`no shutdown`) restores both Layer 2 link forwarding and its connected subnet route.',
        ],
        commands: [
          { cmd: 'show ip interface brief', note: 'Compare IP, Admin state, and Protocol/Link state' },
          { cmd: 'show ip route', note: 'Confirm connected routes disappear when down' },
          { cmd: 'interface g0/1 -> no shutdown', note: 'Re-enable disabled router interface' },
        ],
        labId: 'L05',
      },
    ],
  },
  {
    id: 'MOD-2',
    number: 2,
    title: 'Module 2: Switching, VLANs & Loop Protection',
    subtitle: 'Segment broadcast domains with IEEE 802.1Q VLANs, trunks, Router-on-a-Stick, and Spanning Tree.',
    status: 'coming-soon',
    badge: 'Planned · M3',
    lessons: [
      {
        id: '2.1',
        code: '2.1',
        title: 'Access VLANs & Broadcast Isolation',
        durationMin: 4,
        summary: 'Separate switches into isolated Layer 2 VLANs so hosts on the same subnet cannot bridge across VLAN boundaries.',
        keyPoints: [],
        commands: [],
      },
      {
        id: '2.2',
        code: '2.2',
        title: '802.1Q Trunks & Inter-VLAN Routing',
        durationMin: 5,
        summary: 'Carry multiple tagged VLANs between switches and route between them using router subinterfaces.',
        keyPoints: [],
        commands: [],
      },
      {
        id: '2.3',
        code: '2.3',
        title: 'Spanning Tree Protocol (STP) Loop Prevention',
        durationMin: 4,
        summary: 'Elect a root bridge and block redundant switch links without broadcast storms.',
        keyPoints: [],
        commands: [],
      },
    ],
  },
  {
    id: 'MOD-3',
    number: 3,
    title: 'Module 3: Core Services & Path Diagnostics',
    subtitle: 'Automated IPv4 addressing with DHCP, name resolution with DNS, HTTP checks, and hop-by-hop traceroute.',
    status: 'coming-soon',
    badge: 'Planned · M3',
    lessons: [
      {
        id: '3.1',
        code: '3.1',
        title: 'Hop-by-Hop Path Discovery with Traceroute',
        durationMin: 3,
        summary: 'Use incrementing IPv4 TTL probes and ICMP Time Exceeded replies to isolate where packets stop.',
        keyPoints: [],
        commands: [],
      },
      {
        id: '3.2',
        code: '3.2',
        title: 'Dynamic Addressing with Virtual DHCP',
        durationMin: 4,
        summary: 'Configure a DHCP server pool and trace Discover/Offer/Request/Ack leases.',
        keyPoints: [],
        commands: [],
      },
      {
        id: '3.3',
        code: '3.3',
        title: 'DNS Name Resolution & Basic HTTP Checks',
        durationMin: 4,
        summary: 'Resolve hostnames via local DNS records and verify end-to-end TCP/HTTP responses.',
        keyPoints: [],
        commands: [],
      },
    ],
  },
];

export function getLessonForLab(labId: string): CourseLesson | undefined {
  for (const mod of COURSE_MODULES) {
    for (const lesson of mod.lessons) {
      if (lesson.labId === labId) return lesson;
    }
  }
  return undefined;
}
