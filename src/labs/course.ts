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
          { cmd: 'Configure tab → eth0 IP', note: 'Assign 192.168.10.10/24 on H1 and .20/24 on H2' },
          { cmd: 'ipconfig', note: 'Show PC IPv4, mask, MAC, and link state' },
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
          { cmd: 'Configure tab → H2 eth0', note: 'Restore H2 to 192.168.10.20/24' },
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
          { cmd: 'Configure tab → Default gateway', note: 'Set 192.168.10.1 on H1 and 192.168.20.1 on H2' },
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
    status: 'available',
    badge: '3 Hands-On Labs',
    lessons: [
      {
        id: '2.1',
        code: '2.1',
        title: 'Access VLANs & Broadcast Isolation',
        durationMin: 4,
        mode: 'learning',
        summary: 'Assign switch access ports to separate VLANs so hosts on the same subnet are isolated at Layer 2.',
        keyPoints: [
          'A switch maintains one MAC forwarding table per VLAN (`vlan|mac`), keeping broadcasts and unknown unicast within the port VLAN.',
          'Hosts on different access VLANs cannot resolve each other via ARP even when they share the same IPv4 subnet.',
          'Move ports cleanly using `switchport access vlan <id>` or the Switch port controls in Configure.',
        ],
        commands: [
          { cmd: 'vlan 10', note: 'Create VLAN 10 in switch global config mode' },
          { cmd: 'interface p1 -> switchport mode access', note: 'Set access port mode' },
          { cmd: 'switchport access vlan 10', note: 'Assign port to VLAN 10' },
          { cmd: 'show vlan brief', note: 'Verify VLAN port membership' },
        ],
        labId: 'L06',
      },
      {
        id: '2.2',
        code: '2.2',
        title: '802.1Q Trunks & Inter-VLAN Routing',
        durationMin: 5,
        mode: 'learning',
        summary: 'Carry multiple tagged VLANs across an 802.1Q trunk to a router configured with dot1Q subinterfaces.',
        keyPoints: [
          'An 802.1Q trunk tags frames with their VLAN ID (leaving only the native VLAN untagged) and enforces its allowed VLAN list.',
          'Router-on-a-Stick uses virtual subinterfaces (e.g. `g0/0.10`, `g0/0.20`) with `encapsulation dot1q <id>` on one physical link.',
          'Both switch trunk allowed VLANs and router subinterface tags must match for inter-VLAN traffic to route.',
        ],
        commands: [
          { cmd: 'S1(config-if)# switchport mode trunk', note: 'Enable 802.1Q trunking on S1 p3' },
          { cmd: 'S1(config-if)# switchport trunk allowed vlan 10,20', note: 'Permit VLANs 10 and 20' },
          { cmd: 'R1(config)# interface g0/0.10', note: 'Create router dot1Q subinterface' },
          { cmd: 'R1(config-if)# encapsulation dot1q 10', note: 'Bind subinterface to VLAN 10' },
          { cmd: 'R1(config-if)# ip address 192.168.10.1 255.255.255.0', note: 'Set VLAN 10 gateway IP' },
        ],
        labId: 'L07',
      },
      {
        id: '2.3',
        code: '2.3',
        title: 'Spanning Tree Protocol (STP) Loop Prevention',
        durationMin: 4,
        mode: 'learning',
        summary: 'Elect a Root Bridge and block redundant switch links automatically to prevent broadcast storms.',
        keyPoints: [
          'Without loop protection, redundant Ethernet switch links flood broadcasts endlessly.',
          'STP exchanges BPDUs (`01:80:c2:00:00:00`) to elect one Root Bridge (lowest priority, tie-broken by lowest MAC).',
          'Each switch picks its lowest-cost path toward the Root Bridge (`Root Port`) and places redundant ports into `BLK` (`Alternate`). If an active link fails, alternate ports recover forwarding.',
        ],
        commands: [
          { cmd: 'show spanning-tree', note: 'Inspect Root ID, Bridge ID, and port FWD/BLK roles' },
          { cmd: 'S1(config)# spanning-tree mode stp', note: 'Enable STP on a switch' },
          { cmd: 'S1(config)# spanning-tree priority 4096', note: 'Lower priority to win Root Bridge election' },
          { cmd: 'S1(config)# no spanning-tree', note: 'Disable STP (blocked while an L2 loop exists)' },
        ],
        labId: 'L09',
      },
    ],
  },
  {
    id: 'MOD-3',
    number: 3,
    title: 'Module 3: Core Services & Path Diagnostics',
    subtitle: 'Hop-by-hop traceroute diagnostics, automated IPv4 addressing with DHCP, DNS, and HTTP checks.',
    status: 'available',
    badge: '3 Hands-On Labs',
    lessons: [
      {
        id: '3.1',
        code: '3.1',
        title: 'Hop-by-Hop Path Discovery with Traceroute',
        durationMin: 3,
        mode: 'troubleshooting',
        summary: 'Use incrementing IPv4 TTL probes and ICMP Time Exceeded replies to locate missing routes.',
        keyPoints: [
          'Traceroute sends probes starting at TTL=1 so each router decrements TTL to 0 and returns an ICMP Time Exceeded message.',
          'Every hop reply also needs a valid return path back to the source IP; a missing return route causes `* Request timed out`.',
          'Use `tracert <IP>` on PCs (`traceroute <IP>` on routers) to isolate which hop stopped replying.',
        ],
        commands: [
          { cmd: 'tracert 192.168.20.20', note: 'Trace hops from PC CLI' },
          { cmd: 'traceroute -m 10 192.168.20.20', note: 'Trace hops from Router CLI' },
          { cmd: 'show ip route', note: 'Compare forward and return routes on R1/R2' },
        ],
        labId: 'L08',
      },
      {
        id: '3.2',
        code: '3.2',
        title: 'Dynamic Addressing with Virtual DHCP',
        durationMin: 4,
        mode: 'learning',
        summary: 'Configure a DHCP server pool and trace Discover/Offer/Request/Ack leases.',
        keyPoints: [
          'A host without an IP broadcasts DHCPDISCOVER on UDP 68 -> 67 inside its local Layer 2 broadcast domain.',
          'The DHCP server picks an unused pool IP (DHCPOFFER), confirms ownership (DHCPREQUEST), and binds the lease (DHCPACK).',
          'DHCP leases can supply IPv4 address, mask, default gateway, and DNS server together.',
        ],
        commands: [
          { cmd: 'Configure SRV1 → DHCP Server', note: 'Set pool range and enable DHCP service' },
          { cmd: 'ipconfig /renew', note: 'Request a dynamic lease from PC CLI' },
          { cmd: 'ipconfig /release', note: 'Release the active IPv4 lease' },
        ],
        labId: 'L10',
      },
      {
        id: '3.3',
        code: '3.3',
        title: 'DNS Name Resolution & Basic HTTP Checks',
        durationMin: 4,
        mode: 'learning',
        summary: 'Resolve hostnames via local DNS records and verify end-to-end TCP/HTTP responses.',
        keyPoints: [
          'DNS translates readable hostnames into IPv4 addresses via UDP port 53 before TCP connections begin.',
          'HTTP opens a 3-way TCP handshake (SYN -> SYN/ACK -> ACK) to server port 80 and sends GET requests.',
          'Valid paths return 200 OK; missing paths return 404 Not Found; disabled TCP ports refuse connections cleanly.',
        ],
        commands: [
          { cmd: 'Configure H1 → DNS Server', note: 'Point H1 at SRV1 (192.168.10.50)' },
          { cmd: 'nslookup web.konek.local', note: 'Test virtual DNS A-record lookup' },
          { cmd: 'curl http://web.konek.local/', note: 'Fetch root page (200) or unknown path (404)' },
        ],
        labId: 'L11',
      },
    ],
  },
  {
    id: 'MOD-4',
    number: 4,
    title: 'Module 4: Wireless, Dynamic Routing & Security',
    subtitle: '802.11 Wi-Fi AP association alongside upcoming dynamic routing, security, and IPv6 labs.',
    status: 'available',
    badge: '3 Hands-On Labs',
    lessons: [
      {
        id: '4.1',
        code: '4.1',
        title: 'Wireless AP Association & Bridged Wi-Fi LAN',
        durationMin: 4,
        mode: 'learning',
        summary: 'Associate a host wlan0 interface to a WPA2 Access Point and lease DHCP from the wired LAN.',
        keyPoints: [
          'Wireless links require matching SSID and WPA2 passphrase (plus enabled AP radio) before Layer 2 frames pass.',
          'An Access Point bridges associated 802.11 clients seamlessly onto its wired Ethernet uplink broadcast domain.',
          'Wired links use solid green cables on canvas while wireless associations appear as dotted cyan Wi-Fi links.',
        ],
        commands: [
          { cmd: 'wifi status', note: 'Inspect wlan0 SSID and AP association state' },
          { cmd: 'wifi connect KONEK-Lab konek2026', note: 'Configure SSID & WPA2 key on host' },
          { cmd: 'ipconfig /renew', note: 'Lease IPv4 via DHCP across Wi-Fi to wired SRV1' },
          { cmd: 'show wireless', note: 'View AP radio, SSID, and client status on AP CLI' },
        ],
        labId: 'L12',
      },
      {
        id: '4.2',
        code: '4.2',
        title: 'Dynamic Routing with RIPv2',
        durationMin: 4,
        mode: 'learning',
        summary: 'Replace manual static routes by enabling RIPv2 so routers advertise and learn subnets automatically.',
        keyPoints: [
          'RIPv2 uses hop count (Administrative Distance 120) and advertises directly connected plus learned remote subnets.',
          'Connected and static routes take precedence over RIPv2 for the same prefix length.',
          'Split horizon omits routes back out the interface they were learned from to prevent distance-vector loops.',
        ],
        commands: [
          { cmd: 'R1(config)# router rip', note: 'Enable RIPv2 on R1' },
          { cmd: 'R1# show ip protocols', note: 'Confirm RIPv2 active state and route count' },
          { cmd: 'R1# show ip route', note: 'Verify learned [R] routes with metric [120/2]' },
        ],
        labId: 'L13',
      },
      {
        id: '4.3',
        code: '4.3',
        title: 'Single-Area OSPF & Automatic Failover',
        durationMin: 5,
        mode: 'learning',
        summary: 'Form OSPF Area 0 adjacencies across a redundant triangle and watch SPF reconverge on link failure.',
        keyPoints: [
          'OSPF routers exchange Hellos and Link-State Advertisements (LSAs) within Area 0 to build a shared topology map.',
          'Dijkstra Shortest Path First (SPF) selects the lowest total link-cost path (AD 110, beats RIP AD 120).',
          'When a transit link fails, updated LSAs flood across surviving links and SPF automatically reroutes traffic.',
        ],
        commands: [
          { cmd: 'R1(config)# router ospf 1', note: 'Enable Single-Area OSPF on R1' },
          { cmd: 'R1# show ip ospf neighbor', note: 'Verify FULL adjacencies to neighbors' },
          { cmd: 'R1# show ip route', note: 'Inspect [O] routes installed by SPF' },
        ],
        labId: 'L14',
      },
    ],
  },
  {
    id: 'MOD-5',
    number: 5,
    title: 'Module 5: Network Security, NAT & IPv6',
    subtitle: 'Stateful firewall ACLs, overload NAT/PAT address translation, and dual-stack IPv6.',
    status: 'available',
    badge: '3 Hands-On Labs',
    lessons: [
      {
        id: '5.1',
        code: '5.1',
        title: 'Firewall ACL Filtering (ICMP vs HTTP)',
        durationMin: 4,
        mode: 'learning',
        summary: 'Filter forwarded traffic by protocol and port so web traffic passes while ICMP pings are denied.',
        keyPoints: [
          'A firewall inspects forwarded packets sequentially against rules before falling back to its default chain policy.',
          'Protocol-specific rules (such as denying ICMP while permitting TCP/80) allow fine-grained service control.',
          'Blocked packets emit firewall drop trace events with the exact rule reason.',
        ],
        commands: [
          { cmd: 'FW1(config)# access-list deny icmp any any', note: 'Block forwarded ICMP pings on FW1' },
          { cmd: 'FW1# show access-lists', note: 'Inspect active forward ACL rules and policy' },
          { cmd: 'H1> curl http://192.168.20.50/', note: 'Confirm HTTP still returns 200 OK' },
        ],
        labId: 'L15',
      },
      {
        id: '5.2',
        code: '5.2',
        title: 'Overload NAT / PAT at the Network Edge',
        durationMin: 4,
        mode: 'learning',
        summary: 'Translate private RFC 1918 LAN addresses onto a public router WAN interface using stateful NAT/PAT.',
        keyPoints: [
          'Without NAT, upstream routers drop replies to private addresses (e.g. 192.168.10.0/24) that lack return routes.',
          'Overload NAT (masquerade) rewrites source IP to the egress interface IP and remaps colliding TCP/UDP source ports.',
          'Connection tracking (conntrack) reverses the translation automatically for returning reply packets.',
        ],
        commands: [
          { cmd: 'R1(config)# ip nat inside source overload g0/1 192.168.10.0/24', note: 'Enable PAT on WAN port g0/1' },
          { cmd: 'R1# show ip nat translations', note: 'Inspect active Inside Local/Global mappings' },
        ],
        labId: 'L16',
      },
      {
        id: '5.3',
        code: '5.3',
        title: 'Dual-Stack IPv6, NDP & ICMPv6 Routing',
        durationMin: 4,
        mode: 'learning',
        summary: 'Configure 128-bit IPv6 addresses, enable router unicast routing, and trace Neighbor Discovery (NS/NA).',
        keyPoints: [
          'IPv6 replaces IPv4 ARP with ICMPv6 Neighbor Solicitation (ndp-ns) and Neighbor Advertisement (ndp-na).',
          'Routers require `ipv6 unicast-routing` enabled before forwarding IPv6 packets across prefixes.',
          'Hosts and routers can run IPv4 and IPv6 simultaneously on the same Ethernet/Wi-Fi interfaces (dual-stack).',
        ],
        commands: [
          { cmd: 'R1(config)# ipv6 unicast-routing', note: 'Enable IPv6 forwarding on R1' },
          { cmd: 'R1(config-if)# ipv6 address 2001:db8:2::1/64', note: 'Assign IPv6 CIDR on interface' },
          { cmd: 'H1> ping 2001:db8:2::20', note: 'Send ICMPv6 echo probes' },
          { cmd: 'H1> ndp -a', note: 'Inspect learned IPv6 Neighbor Discovery cache' },
        ],
        labId: 'L17',
      },
    ],
  },
  {
    id: 'MOD-6',
    number: 6,
    title: 'Module 6: Port Security & Multi-Layer Troubleshooting',
    subtitle: 'Switch MAC-address lockdown and combined routing, firewall, NAT, and IPv6 repair labs.',
    status: 'available',
    badge: '3 Hands-On Labs',
    lessons: [
      {
        id: '6.1',
        code: '6.1',
        title: 'Switch Port Security (MAC Lock & Violations)',
        durationMin: 4,
        mode: 'learning',
        summary: 'Limit allowed MAC addresses per switch access port and observe Restrict vs Shutdown violations.',
        keyPoints: [
          'Port security tracks source MAC addresses seen on an access port up to a configured maximum (1..16).',
          'Restrict mode drops unauthorized MAC frames and increments violation counters while keeping permitted hosts online.',
          'Shutdown mode err-disables the port until an administrator clears the fault with `no shutdown`.',
        ],
        commands: [
          { cmd: 'S1(config-if)# switchport port-security', note: 'Enable port security on interface' },
          { cmd: 'S1(config-if)# switchport port-security maximum 1', note: 'Allow at most 1 learned MAC' },
          { cmd: 'S1# show port-security', note: 'Inspect secure counts, violation mode, and port status' },
        ],
        labId: 'L18',
      },
      {
        id: '6.2',
        code: '6.2',
        title: 'Multi-Layer Repair: OSPF + Firewall TCP/80',
        durationMin: 5,
        mode: 'troubleshooting',
        summary: 'Diagnose both an unconfigured OSPF edge router and a stateful HTTP deny ACL rule.',
        keyPoints: [
          'Routing and firewall policies fail differently: missing routes stall pings before TCP ever starts.',
          'Once L3 reachability succeeds, inspect forward ACL chains (`show access-lists`) for service-specific drops.',
        ],
        commands: [
          { cmd: 'R1(config)# router ospf 1', note: 'Enable OSPF Area 0 to join FW1 and R2' },
          { cmd: 'FW1# show access-lists', note: 'Identify rule blocking TCP port 80' },
          { cmd: 'FW1(config)# no access-list 1', note: 'Remove the blocking HTTP rule' },
        ],
        labId: 'L19',
      },
      {
        id: '6.3',
        code: '6.3',
        title: 'Dual-Stack Edge NAT & IPv6 Troubleshooting',
        durationMin: 5,
        mode: 'troubleshooting',
        summary: 'Restore both private-to-public IPv4 Overload NAT and native IPv6 forwarding on an ISP edge router.',
        keyPoints: [
          'IPv4 private subnets need WAN Overload NAT/PAT when upstream routers lack private return routes.',
          'IPv6 requires explicit `ipv6 unicast-routing` enabled on every forwarding router even when link addresses are configured.',
        ],
        commands: [
          { cmd: 'R1(config)# ip nat inside source overload g0/1 192.168.10.0/24', note: 'Translate private IPv4 onto WAN IP' },
          { cmd: 'R1(config)# ipv6 unicast-routing', note: 'Enable global IPv6 packet forwarding' },
        ],
        labId: 'L20',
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
