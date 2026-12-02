import type { LabProgressRecord } from './types';

export interface CourseCommandNote {
  cmd: string;
  note: string;
}

export interface CourseLesson {
  id: string;
  code: string;
  title: string;
  durationMin: number;
  level?: 'Beginner' | 'Intermediate' | 'Advanced';
  mode?: 'learning' | 'troubleshooting';
  summary: string;
  analogy?: string;
  keyPoints: string[];
  tryItSteps?: string[];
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
    id: 'MOD-0',
    number: 0,
    title: 'Module 0: Start Here — Networking Basics',
    subtitle: 'Absolute beginner path inspired by Cisco ITN: first cable, OSI layers, IPv4 subnetting, and IOS CLI modes.',
    status: 'available',
    badge: '4 Beginner Labs',
    lessons: [
      {
        id: '0.1',
        code: '0.1',
        title: 'Networks, Cables & Your Very First Ping',
        durationMin: 3,
        level: 'Beginner',
        mode: 'learning',
        summary: 'Connect two PCs directly with an Ethernet link, assign same-subnet IPs, and watch an animated envelope deliver.',
        analogy: 'Think of a cable as the road, an IP address as the street address, and `ping` as mailing a postcard that asks "Are you home?" so the other PC mails back "Yes!"',
        keyPoints: [
          'Devices need two things before they can talk: a physical or Wi-Fi connection (`UP`) and addresses on the same IPv4 network.',
          'An IPv4 address with `/24` (`255.255.255.0`) means the first three numbers (like `192.168.1.x`) identify the street, and the last number identifies the house.',
          'Before sending an ICMP echo packet, a host checks ARP ("who owns that IP address?") and gets the destination MAC address.',
        ],
        tryItSteps: [
          'Tap `Connect`, then tap `PC1` and `PC2` to link `eth0 ↔ eth0`.',
          'Tap `PC1` → `Configure` tab and apply `192.168.1.1/24`; repeat on `PC2` with `192.168.1.2/24`.',
          'Tap `✉ Send` on the top bar, then tap `PC1` and `PC2` to watch the animated letter travel across the wire!',
        ],
        commands: [
          { cmd: 'Connect -> PC1 -> PC2', note: 'Attach Ethernet cable between eth0 ports' },
          { cmd: 'Configure -> eth0 IP = 192.168.1.1/24', note: 'Assign IPv4 address & /24 mask on PC1' },
          { cmd: '✉ Send -> PC1 -> PC2', note: 'Send visual ICMP letter & verify ✓ Delivered' },
          { cmd: 'ipconfig', note: 'Check IPv4, subnet mask, and link status in Terminal' },
        ],
        labId: 'B01',
      },
      {
        id: '0.2',
        code: '0.2',
        title: 'OSI / TCP-IP Layers: How a Packet Moves',
        durationMin: 4,
        level: 'Beginner',
        mode: 'learning',
        summary: 'See how Switches (Layer 2 MACs) and Routers (Layer 3 IP gateways) work together end-to-end.',
        analogy: 'A Switch works like a mailroom inside one building (reading apartment numbers/MACs), while a Router is the post office connecting two different cities (reading ZIP codes/IPs).',
        keyPoints: [
          'OSI Layer 1 carries signals on cables/Wi-Fi; Layer 2 (`MAC`) moves frames inside one LAN; Layer 3 (`IP`) routes packets across LANs.',
          'Whenever `H1` (`192.168.10.10`) sends to `H2` (`192.168.20.20`) in a different subnet, `H1` sends the frame to its Default Gateway (`R1`).',
          'At each router hop, Ethernet L2 headers are rewritten for the next link while source/destination L3 IP addresses stay end-to-end.',
        ],
        tryItSteps: [
          'Try `✉ Send` from `H1` to `H2` before configuring anything to see why an unrouted off-subnet packet fails immediately.',
          'Select `H1` → `Configure` and set Default Gateway to `192.168.10.1` (R1).',
          'Tap `✉ Send` (`H1` → `H2`) and open the `Packets` tab to match L2 MAC vs L3 IP fields.',
        ],
        commands: [
          { cmd: 'Configure H1 -> Gateway 192.168.10.1', note: 'Point H1 to its local router interface R1:g0/0' },
          { cmd: '✉ Send -> H1 -> H2', note: 'Watch the letter hop H1 -> S1 -> R1 -> H2 and back' },
          { cmd: 'tracert 192.168.20.20', note: 'List each Layer-3 hop along the path' },
        ],
        labId: 'B02',
      },
      {
        id: '0.3',
        code: '0.3',
        title: 'IPv4 Subnetting & /26 Prefix Practice',
        durationMin: 4,
        level: 'Beginner',
        mode: 'learning',
        summary: 'Split a `/24` network into `/26` blocks (`255.255.255.192`) so two LANs route cleanly.',
        analogy: 'Subnetting is like dividing one big office floor (256 desks in `/24`) into four smaller rooms of 64 desks each (`/26`) with doors (router interfaces) between rooms.',
        keyPoints: [
          'A `/24` prefix has 24 network bits and 8 host bits. Borrowing 2 bits makes `/26` (`255.255.255.192`), creating block sizes of `64`.',
          'The four `/26` blocks inside `192.168.50.0/24` are `.0–.63` (first block), `.64–.127` (second block), `.128–.191`, and `.192–.255`.',
          'Using `/24` instead of `/26` on a host causes subnet overlap and makes the host wrongly think remote peers are local.',
        ],
        tryItSteps: [
          'Notice `R1` already uses `192.168.50.1/26` on `g0/0` (first block) and `192.168.50.65/26` on `g0/1` (second block).',
          'Set `H1` `eth0` = `192.168.50.10/26` (Gateway `192.168.50.1`).',
          'Set `H2` `eth0` = `192.168.50.70/26` (Gateway `192.168.50.65`) and test with `✉ Send`!',
        ],
        commands: [
          { cmd: 'H1 eth0: 192.168.50.10 /26', note: 'Block 1 usable range .1–.62, mask 255.255.255.192' },
          { cmd: 'H2 eth0: 192.168.50.70 /26', note: 'Block 2 usable range .65–.126, mask 255.255.255.192' },
          { cmd: 'ping 192.168.50.70', note: 'Verify routed reachability across both /26 blocks' },
        ],
        labId: 'B03',
      },
      {
        id: '0.4',
        code: '0.4',
        title: 'Cisco IOS CLI Modes: >, #, (config)#, (config-if)#',
        durationMin: 4,
        level: 'Beginner',
        mode: 'learning',
        summary: 'Master Cisco IOS prompt hierarchy (`User`, `Privileged`, `Global Config`, `Interface`) to bring up a router port.',
        analogy: 'IOS CLI modes work like security clearance doors: `>` lets you peek, `#` gives full read-only diagnostics, `(config)#` lets you edit device settings, and `(config-if)#` edits one specific cable port.',
        keyPoints: [
          'User EXEC (`R1>`) only runs safe checks; type `enable` to enter Privileged EXEC (`R1#`).',
          'Type `configure terminal` (or `conf t`) to reach Global Config (`R1(config)#`), then `interface g0/1` for Port Config (`R1(config-if)#`).',
          'Cisco router ports start administratively `shutdown` by default — always run `no shutdown` after setting an IP address.',
        ],
        tryItSteps: [
          'Tap `R1` → `Terminal` and run `show ip interface brief` (`?` shows valid commands at every prompt).',
          'Enter `enable` → `configure terminal` → `interface g0/1`.',
          'Run `ip address 10.1.2.1 255.255.255.0`, then `no shutdown`, then `end`, and test `✉ Send` from `PC1` to `SRV1`!',
        ],
        commands: [
          { cmd: 'enable', note: 'Move from R1> (User) to R1# (Privileged EXEC)' },
          { cmd: 'configure terminal', note: 'Enter R1(config)# global configuration mode' },
          { cmd: 'interface g0/1', note: 'Enter R1(config-if)# for port g0/1' },
          { cmd: 'ip address 10.1.2.1 255.255.255.0', note: 'Assign IPv4 address + dotted subnet mask' },
          { cmd: 'no shutdown', note: 'Administratively turn the router interface UP' },
        ],
        labId: 'B04',
      },
    ],
  },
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
        level: 'Beginner',
        mode: 'learning',
        summary: 'Wire two PCs to a switch, assign same-subnet IPv4 addresses, and observe ARP + MAC learning.',
        analogy: 'Imagine shouting a classmate\'s name across a quiet room ("Who has IP 192.168.10.20?") so they raise their hand (MAC address), while the switch writes down which desk each person sits at.',
        keyPoints: [
          'An Ethernet switch learns source MAC addresses on ingress ports and forwards unicast frames out only the learned port.',
          'Before sending an ICMP echo on the same subnet, a host checks its ARP cache and broadcasts an ARP request if unknown.',
          'Same-subnet hosts exchange frames directly at Layer 2 without needing a router or default gateway.',
        ],
        tryItSteps: [
          'Tap `Connect`, then tap `S1` and `H2` to link `S1:p2 ↔ H2:eth0`.',
          'Open `Configure` on `H1` (`192.168.10.10/24`) and `H2` (`192.168.10.20/24`).',
          'Tap `✉ Send` (`H1 → H2`) to watch the ARP broadcast followed by ICMP frames, then tap `Check Lab`.',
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
        level: 'Beginner',
        mode: 'troubleshooting',
        summary: 'Diagnose why two hosts connected to the same switch cannot reach each other across mismatched subnets.',
        analogy: 'Two neighbors plugged into the same building hallway still will not knock directly if one thinks they live on 10th Street while the other is labeled 20th Street.',
        keyPoints: [
          'A host compares network bits (IP & mask) to decide whether a destination is on-link or needs a gateway.',
          'If a host believes the peer is off-subnet and has no default gateway configured, it reports "Network is unreachable" immediately.',
          'Fixing either the IPv4 address or subnet mask restores same-LAN Layer 2 reachability.',
        ],
        tryItSteps: [
          'Try `✉ Send` (`H1 → H2`) or `ipconfig` on both hosts to see the subnet mismatch (`192.168.10.10/24` vs `192.168.20.20/24`).',
          'Select `H2` → `Configure` tab and change `eth0` IP to `192.168.10.20/24`.',
          'Re-run `✉ Send` (`H1 → H2`) and verify `✓ Delivered`.',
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
        level: 'Beginner',
        mode: 'learning',
        summary: 'Connect two separate IPv4 LANs through one router and configure host default gateways.',
        analogy: 'A router sits between two neighborhoods with a front door in each (`g0/0` in LAN 10, `g0/1` in LAN 20) — houses in each neighborhood just need to know which door leads out.',
        keyPoints: [
          'Routers separate broadcast domains: ARP stays local to each LAN while routers forward IP packets across interfaces.',
          'Each host needs a default gateway pointing to its local router interface address on the same subnet.',
          'Across a router hop, Layer 2 source/destination MAC headers are rewritten at each link while Layer 3 IPv4 addresses stay end-to-end (TTL decrements by 1).',
        ],
        tryItSteps: [
          'Open `R1` Terminal (or Configure): set `g0/0` = `192.168.10.1/24` (`no shutdown`) and `g0/1` = `192.168.20.1/24` (`no shutdown`).',
          'Set Default Gateway on `H1` (`192.168.10.1`) and `H2` (`192.168.20.1`).',
          'Tap `✉ Send` (`H1 → H2`) to watch packets cross `S1` and `R1` to `H2`.',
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
        level: 'Beginner',
        mode: 'learning',
        summary: 'Configure symmetric static routes between two routers so both requests and replies cross transit links.',
        analogy: 'Giving a driver directions to another town is only half the trip — the destination town also needs highway signs pointing back home for the return drive.',
        keyPoints: [
          'Routers only know directly connected subnets automatically; remote subnets require static or dynamic routes.',
          'Connectivity is two-way: a request reaching H2 still times out if R2 lacks a return route back to H1.',
          'Routers select the winning route by longest-prefix match (most specific subnet mask wins).',
        ],
        tryItSteps: [
          'On `R1` add route `192.168.20.0/24` via `10.0.0.2` (`ip route 192.168.20.0 255.255.255.0 10.0.0.2`).',
          'On `R2` add the symmetric return route `192.168.10.0/24` via `10.0.0.1`.',
          'Inspect `show ip route` on both routers and verify `✉ Send` (`H1 → H2`).',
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
        level: 'Beginner',
        mode: 'troubleshooting',
        summary: 'Trace a silent cross-LAN failure using interface status and causal packet drops.',
        analogy: 'A closed tollbooth gate (`shutdown`) blocks cars completely AND removes that highway exit from the router\'s GPS map until reopened (`no shutdown`).',
        keyPoints: [
          'Physical link attachment alone is not enough: an interface with admin state DOWN drops frames and withdraws its connected route.',
          'Inspect both administrative state (up/down) and operational state (link + peer present) with CLI or Inspector.',
          'Bringing an interface up (`no shutdown`) restores both Layer 2 link forwarding and its connected subnet route.',
        ],
        tryItSteps: [
          'Tap `✉ Send` (`H1 → H2`) to see the packet drop at `R1` (`no usable route to 192.168.20.20`).',
          'Open `R1` Terminal and run `show ip interface brief` — spot `g0/1` marked `down`.',
          'Run `enable` → `conf t` → `interface g0/1` → `no shutdown`, then re-test `✉ Send`.',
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
    badge: '4 Hands-On Labs',
    lessons: [
      {
        id: '2.1',
        code: '2.1',
        title: 'Access VLANs & Broadcast Isolation',
        durationMin: 4,
        level: 'Intermediate',
        mode: 'learning',
        summary: 'Assign switch access ports to separate VLANs so hosts on the same subnet are isolated at Layer 2.',
        analogy: 'VLANs are color-coded ID badges inside one switch chassis: even if two people stand in the same room, only ports with matching VLAN colors can hear each other.',
        keyPoints: [
          'A switch maintains one MAC forwarding table per VLAN (`vlan|mac`), keeping broadcasts and unknown unicast within the port VLAN.',
          'Hosts on different access VLANs cannot resolve each other via ARP even when they share the same IPv4 subnet.',
          'Move ports cleanly using `switchport access vlan <id>` or the Switch port controls in Configure.',
        ],
        tryItSteps: [
          'On `S1` Terminal (or Configure), assign `p1` and `p2` to `access` VLAN `10`.',
          'Assign `S1` `p3` to `access` VLAN `20`.',
          'Confirm `H1` (`p1`) reaches `H2` (`p2`), while `✉ Send` from `H1` to `H3` (`p3`) stays isolated.',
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
        level: 'Intermediate',
        mode: 'learning',
        summary: 'Carry multiple tagged VLANs across an 802.1Q trunk to a router configured with dot1Q subinterfaces.',
        analogy: 'An 802.1Q trunk works like a shared highway lane carrying packages with colored VLAN stickers so one single router port can serve multiple departments.',
        keyPoints: [
          'An 802.1Q trunk tags frames with their VLAN ID (leaving only the native VLAN untagged) and enforces its allowed VLAN list.',
          'Router-on-a-Stick uses virtual subinterfaces (e.g. `g0/0.10`, `g0/0.20`) with `encapsulation dot1q <id>` on one physical link.',
          'Both switch trunk allowed VLANs and router subinterface tags must match for inter-VLAN traffic to route.',
        ],
        tryItSteps: [
          'On `S1`, set uplink `p3` to `switchport mode trunk` allowing VLANs `10,20`.',
          'On `R1`, create `interface g0/0.10` (`encapsulation dot1q 10`, IP `192.168.10.1/24`) and `g0/0.20` (`encapsulation dot1q 20`, IP `192.168.20.1/24`).',
          'Keep `R1:g0/0` `no shutdown` with no IPv4 on the parent port, then verify `✉ Send` (`H1 → H2`).',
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
        level: 'Intermediate',
        mode: 'learning',
        summary: 'Elect a Root Bridge and block redundant switch links automatically to prevent broadcast storms.',
        analogy: 'When three switches form a triangle ring, STP elects one boss (Root Bridge) and locks one redundant bridge door (`BLK`) so traffic never loops in circles forever.',
        keyPoints: [
          'Without loop protection, redundant Ethernet switch links flood broadcasts endlessly.',
          'STP exchanges BPDUs (`01:80:c2:00:00:00`) to elect one Root Bridge (lowest priority, tie-broken by lowest MAC).',
          'Each switch picks its lowest-cost path toward the Root Bridge (`Root Port`) and places redundant ports into `BLK` (`Alternate`). If an active link fails, alternate ports recover forwarding.',
        ],
        tryItSteps: [
          'Run `show spanning-tree` on `S1`, `S2`, and `S3` to see `S3` currently winning with priority `16384`.',
          'On `S1` run `enable` → `conf t` → `spanning-tree priority 4096` so `S1` wins Root Bridge.',
          'Observe one amber `BLK` edge appear on canvas, then test `✉ Send` (`H1 → H2`).',
        ],
        commands: [
          { cmd: 'show spanning-tree', note: 'Inspect Root ID, Bridge ID, and port FWD/BLK roles' },
          { cmd: 'S1(config)# spanning-tree mode stp', note: 'Enable STP on a switch' },
          { cmd: 'S1(config)# spanning-tree priority 4096', note: 'Lower priority to win Root Bridge election' },
          { cmd: 'S1(config)# no spanning-tree', note: 'Disable STP (blocked while an L2 loop exists)' },
        ],
        labId: 'L09',
      },
      {
        id: '2.4',
        code: '2.4',
        title: 'Layer 3 Switches & Inter-VLAN SVIs',
        durationMin: 4,
        level: 'Intermediate',
        mode: 'learning',
        summary: 'Enable `ip routing` and configure Switch Virtual Interfaces (SVIs) to route between VLANs directly inside a multilayer switch.',
        analogy: 'Instead of sending traffic upstairs to an external router over a single trunk cable (Router-on-a-Stick), a Layer 3 switch puts virtual routing doors (`Vlan10`, `Vlan20`) right inside the building.',
        keyPoints: [
          'By default, a Layer 3 switch forwards Layer 2 frames only until `ip routing` is enabled globally.',
          'Each Switch Virtual Interface (`interface vlan <id>`) holds the default gateway IPv4 for that VLAN subnet and comes up when at least one port in that VLAN is operational.',
          'Directly routed SVI-to-SVI forwarding avoids the single-link bottleneck of Router-on-a-Stick.',
        ],
        tryItSteps: [
          'Open `L3SW1` Configure → Layer 3 Routing & SVIs (or Terminal) and turn `ip routing` ON.',
          'Create `Vlan10` with IP `192.168.10.1/24` and `Vlan20` with IP `192.168.20.1/24`.',
          'Run `show ip route` on `L3SW1` to verify both connected SVIs (`C`), then test `✉ Send` (`H1 → H2`).',
        ],
        commands: [
          { cmd: 'L3SW1(config)# ip routing', note: 'Enable inter-VLAN Layer 3 IPv4 forwarding' },
          { cmd: 'L3SW1(config)# interface vlan 10', note: 'Create or select SVI Vlan10' },
          { cmd: 'L3SW1(config-if)# ip address 192.168.10.1 255.255.255.0', note: 'Assign VLAN 10 gateway IP' },
          { cmd: 'show ip route', note: 'Verify connected SVI subnets' },
        ],
        labId: 'L24',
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
        level: 'Intermediate',
        mode: 'troubleshooting',
        summary: 'Use incrementing IPv4 TTL probes and ICMP Time Exceeded replies to locate missing routes.',
        analogy: 'Traceroute sends messengers with short timers (TTL 1, 2, 3...) — wherever the timer runs out, that router mails back a postcard saying "Stopped at my desk!"',
        keyPoints: [
          'Traceroute sends probes starting at TTL=1 so each router decrements TTL to 0 and returns an ICMP Time Exceeded message.',
          'Every hop reply also needs a valid return path back to the source IP; a missing return route causes `* Request timed out`.',
          'Use `tracert <IP>` on PCs (`traceroute <IP>` on routers) to isolate which hop stopped replying.',
        ],
        tryItSteps: [
          'Run `tracert 192.168.20.20` on `H1` and watch Hop 2 (`R2`) time out.',
          'Compare `show ip route` on `R1` and `R2`, then add `ip route 192.168.10.0 255.255.255.0 10.0.0.1` on `R2`.',
          'Re-run `tracert 192.168.20.20` to confirm all 3 hops (`R1 → R2 → H2`) reply.',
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
        level: 'Intermediate',
        mode: 'learning',
        summary: 'Configure a DHCP server pool and trace Discover/Offer/Request/Ack leases.',
        analogy: 'Instead of hand-writing name tags for 100 guests, a DHCP server acts like a hotel front desk handing out available room numbers automatically on arrival.',
        keyPoints: [
          'A host without an IP broadcasts DHCPDISCOVER on UDP 68 -> 67 inside its local Layer 2 broadcast domain.',
          'The DHCP server picks an unused pool IP (DHCPOFFER), confirms ownership (DHCPREQUEST), and binds the lease (DHCPACK).',
          'DHCP leases can supply IPv4 address, mask, default gateway, and DNS server together.',
        ],
        tryItSteps: [
          'Select `SRV1` → `Configure` tab and enable DHCP Server with range `192.168.10.100` to `192.168.10.120`.',
          'Open `H1` Terminal and run `ipconfig /renew` to watch Discover/Offer/Request/Ack.',
          'Run `ipconfig` on `H1` to confirm it received a valid `.100–.120` lease.',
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
        level: 'Intermediate',
        mode: 'learning',
        summary: 'Resolve hostnames via local DNS records and verify end-to-end TCP/HTTP responses.',
        analogy: 'DNS is your phone\'s contacts list (turning `web.konek.local` into an IP number), while HTTP is the actual phone call made after looking up the number.',
        keyPoints: [
          'DNS translates readable hostnames into IPv4 addresses via UDP port 53 before TCP connections begin.',
          'HTTP opens a 3-way TCP handshake (SYN -> SYN/ACK -> ACK) to server port 80 and sends GET requests.',
          'Valid paths return 200 OK; missing paths return 404 Not Found; disabled TCP ports refuse connections cleanly.',
        ],
        tryItSteps: [
          'Ensure `SRV1` has DNS (`web.konek.local -> 192.168.10.50`) and HTTP enabled in Configure.',
          'Select `H1` → `Configure` and set DNS Server to `192.168.10.50`.',
          'Run `nslookup web.konek.local` and `curl http://web.konek.local/` in `H1` Terminal.',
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
    title: 'Module 4: Wireless & Dynamic Routing Protocols',
    subtitle: '802.11 Wi-Fi AP association, RIPv2 distance-vector routing, and Single-Area OSPF Area 0 failover.',
    status: 'available',
    badge: '3 Hands-On Labs',
    lessons: [
      {
        id: '4.1',
        code: '4.1',
        title: 'Wireless AP Association & Bridged Wi-Fi LAN',
        durationMin: 4,
        level: 'Intermediate',
        mode: 'learning',
        summary: 'Associate a host wlan0 interface to a WPA2 Access Point and lease DHCP from the wired LAN.',
        analogy: 'A Wi-Fi Access Point turns invisible radio waves into the exact same Ethernet switch network — once you type the matching Wi-Fi name (SSID) and password, your laptop shares the wired LAN.',
        keyPoints: [
          'Wireless links require matching SSID and WPA2 passphrase (plus enabled AP radio) before Layer 2 frames pass.',
          'An Access Point bridges associated 802.11 clients seamlessly onto its wired Ethernet uplink broadcast domain.',
          'Wired links use solid green cables on canvas while wireless associations appear as dotted cyan Wi-Fi links.',
        ],
        tryItSteps: [
          'Open `H1` Terminal and run `wifi connect KONEK-Lab konek2026` (the dotted link turns cyan).',
          'Run `ipconfig /renew` on `H1` to lease an IPv4 address from wired `SRV1`.',
          'Tap `✉ Send` (`H1 → H2`) to watch the envelope travel wirelessly to `AP1` and wired to `H2`.',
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
        level: 'Intermediate',
        mode: 'learning',
        summary: 'Replace manual static routes by enabling RIPv2 so routers advertise and learn subnets automatically.',
        analogy: 'Instead of hand-carving highway signs on every corner, RIPv2 routers gossip every few seconds ("I can reach LAN 20 in 1 hop!") so neighbors learn paths automatically.',
        keyPoints: [
          'RIPv2 uses hop count (Administrative Distance 120) and advertises directly connected plus learned remote subnets.',
          'Connected and static routes take precedence over RIPv2 for the same prefix length.',
          'Split horizon omits routes back out the interface they were learned from to prevent distance-vector loops.',
        ],
        tryItSteps: [
          'Enable RIPv2 on `R1` (`enable` → `conf t` → `router rip`) and repeat on `R2`.',
          'Wait a few seconds for simulation ticks, then run `show ip route` to verify `[R]` routes appear.',
          'Run `✉ Send` (`H1 → H2`) and confirm delivery.',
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
        level: 'Intermediate',
        mode: 'learning',
        summary: 'Form OSPF Area 0 adjacencies across a redundant triangle and watch SPF reconverge on link failure.',
        analogy: 'If RIP is neighbors sharing gossip, OSPF is giving every router the complete street map (LSDB) so each computes the fastest route itself — and detours instantly if one road closes.',
        keyPoints: [
          'OSPF routers exchange Hellos and Link-State Advertisements (LSAs) within Area 0 to build a shared topology map.',
          'Dijkstra Shortest Path First (SPF) selects the lowest total link-cost path (AD 110, beats RIP AD 120).',
          'When a transit link fails, updated LSAs flood across surviving links and SPF automatically reroutes traffic.',
        ],
        tryItSteps: [
          'Run `enable` → `conf t` → `router ospf 1` on `R1`, `R2`, and `R3`.',
          'Check `show ip ospf neighbor` (`FULL` state) and `show ip route` (`[O]` routes).',
          'Test `✉ Send` (`H1 → H2`), then `shutdown` one transit link to verify OSPF failover.',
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
        level: 'Advanced',
        mode: 'learning',
        summary: 'Filter forwarded traffic by protocol and port so web traffic passes while ICMP pings are denied.',
        analogy: 'A firewall ACL works like a bouncer\'s clipboard checked top-to-bottom: visitors carrying web requests (`TCP/80`) walk straight in, while pings (`ICMP`) get turned away at the door.',
        keyPoints: [
          'A firewall inspects forwarded packets sequentially against rules before falling back to its default chain policy.',
          'Protocol-specific rules (such as denying ICMP while permitting TCP/80) allow fine-grained service control.',
          'Blocked packets emit firewall drop trace events with the exact rule reason.',
        ],
        tryItSteps: [
          'Open `FW1` Terminal and run `enable` → `conf t` → `access-list deny icmp any any`.',
          'Tap `✉ Send` (`H1 → SRV1`) and observe `FW1` light up red with `✗ Dropped at FW1`.',
          'Open `H1` Terminal and run `curl http://192.168.20.50/` to confirm HTTP `200 OK` still passes.',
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
        level: 'Advanced',
        mode: 'learning',
        summary: 'Translate private RFC 1918 LAN addresses onto a public router WAN interface using stateful NAT/PAT.',
        analogy: 'Overload NAT acts like one company receptionist handling calls for 50 staff: outbound calls show the company\'s public phone number plus a tracking extension so replies return to the right desk.',
        keyPoints: [
          'Without NAT, upstream routers drop replies to private addresses (e.g. 192.168.10.0/24) that lack return routes.',
          'Overload NAT (masquerade) rewrites source IP to the egress interface IP and remaps colliding TCP/UDP source ports.',
          'Connection tracking (conntrack) reverses the translation automatically for returning reply packets.',
        ],
        tryItSteps: [
          'Open `R1` Terminal and run `enable` → `conf t` → `ip nat inside source overload g0/1 192.168.10.0/24`.',
          'Tap `✉ Send` (`H1 → SRV1`) and run `curl http://198.51.100.50/` on `H1`.',
          'Check `show ip nat translations` on `R1` to view active local-to-global port mappings.',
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
        level: 'Advanced',
        mode: 'learning',
        summary: 'Configure 128-bit IPv6 addresses, enable router unicast routing, and trace Neighbor Discovery (NS/NA).',
        analogy: 'Running IPv4 and IPv6 together (dual-stack) is like speaking two languages cleanly — `ipv6 unicast-routing` switches on the router\'s IPv6 translator so 128-bit packets flow.',
        keyPoints: [
          'IPv6 replaces IPv4 ARP with ICMPv6 Neighbor Solicitation (ndp-ns) and Neighbor Advertisement (ndp-na).',
          'Routers require `ipv6 unicast-routing` enabled before forwarding IPv6 packets across prefixes.',
          'Hosts and routers can run IPv4 and IPv6 simultaneously on the same Ethernet/Wi-Fi interfaces (dual-stack).',
        ],
        tryItSteps: [
          'On `R1`, run `enable` → `conf t` → `ipv6 unicast-routing`.',
          'Select `H2` → `Configure`: apply `eth0` IPv6 `2001:db8:2::20/64` AND IPv6 Default Gateway `2001:db8:2::1`.',
          'Run `ping 2001:db8:2::20` and `ndp -a` on `H1` Terminal, then click `Check Lab`.',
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
        level: 'Advanced',
        mode: 'learning',
        summary: 'Limit allowed MAC addresses per switch access port and observe Restrict vs Shutdown violations.',
        analogy: 'Port Security locks an office wall jack to 1 trusted laptop badge (MAC): if someone plugs in an unauthorized rogue switch or PC, the port either blocks intruders (`restrict`) or locks itself (`shutdown`).',
        keyPoints: [
          'Port security tracks source MAC addresses seen on an access port up to a configured maximum (1..16).',
          'Restrict mode drops unauthorized MAC frames and increments violation counters while keeping permitted hosts online.',
          'Shutdown mode err-disables the port until an administrator clears the fault with `no shutdown`.',
        ],
        tryItSteps: [
          'Open `S1` Terminal and enter `enable` → `conf t` → `interface p1`.',
          'Run `switchport port-security`, `switchport port-security maximum 1`, and `switchport port-security violation restrict`.',
          'Verify `show port-security` and test `✉ Send` (`H1 → SRV1`) cleanly.',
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
        level: 'Advanced',
        mode: 'troubleshooting',
        summary: 'Diagnose both an unconfigured OSPF edge router and a stateful HTTP deny ACL rule.',
        analogy: 'Think of delivering an online package: first the highway network must connect (`OSPF`), and then the building\'s security desk (`FW1`) must allow port `80` web deliveries inside.',
        keyPoints: [
          'Routing and firewall policies fail differently: missing routes stall pings before TCP ever starts.',
          'Once L3 reachability succeeds, inspect forward ACL chains (`show access-lists`) for service-specific drops.',
        ],
        tryItSteps: [
          'Inspect `R1` (`show ip route` / `show ip ospf neighbor`) and enable OSPF (`conf t` → `router ospf 1`).',
          'Wait for `H1 → SRV1` ping to succeed, then check why `curl http://192.168.20.50/` fails.',
          'On `FW1` inspect `show access-lists` and run `no access-list 1` to permit TCP port 80.',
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
        level: 'Advanced',
        mode: 'troubleshooting',
        summary: 'Restore both private-to-public IPv4 Overload NAT and native IPv6 forwarding on an ISP edge router.',
        analogy: 'An edge router runs two lanes side-by-side: IPv4 traffic uses a NAT badge (`overload g0/1`) to reach the public ISP, while IPv6 uses public addresses directly once routing is turned on.',
        keyPoints: [
          'IPv4 private subnets need WAN Overload NAT/PAT when upstream routers lack private return routes.',
          'IPv6 requires explicit `ipv6 unicast-routing` enabled on every forwarding router even when link addresses are configured.',
        ],
        tryItSteps: [
          'On `R1` Terminal enable Overload NAT: `ip nat inside source overload g0/1 192.168.10.0/24`.',
          'Also enable IPv6 forwarding on `R1`: `ipv6 unicast-routing`.',
          'Test both `curl http://198.51.100.50/` and `ping 2001:db8:2::50` from `H1`.',
        ],
        commands: [
          { cmd: 'R1(config)# ip nat inside source overload g0/1 192.168.10.0/24', note: 'Translate private IPv4 onto WAN IP' },
          { cmd: 'R1(config)# ipv6 unicast-routing', note: 'Enable global IPv6 packet forwarding' },
        ],
        labId: 'L20',
      },
    ],
  },
  {
    id: 'MOD-7',
    number: 7,
    title: 'Module 7: Capstone — Small Office & Branch Networks',
    subtitle: 'Combine wired switching, Wi-Fi WPA2, DNS/HTTP services, VLANs, ACLs, and NAT in end-to-end scenarios.',
    status: 'available',
    badge: '2 Capstone Labs',
    lessons: [
      {
        id: '7.1',
        code: '7.1',
        title: 'Small Office Hybrid LAN (Wired + Wi-Fi + Web)',
        durationMin: 6,
        level: 'Advanced',
        mode: 'learning',
        summary: 'Connect a wireless laptop (`wlan0`) and wired desktop (`PC1`) through `AP1`, `S1`, and `R1` to an intranet DNS/HTTP server.',
        analogy: 'Just like a real small business router+AP setup: laptops join over Wi-Fi, desktops plug into Ethernet switch ports, and all devices share one default gateway to reach internal servers.',
        keyPoints: [
          'Wi-Fi Access Points (`AP1`) bridge wireless clients onto the wired switch LAN once SSID (`OFFICE-WiFi`) and WPA2 passphrase (`office2026`) match.',
          'Server reachability requires both end-host gateways (`PC1` -> `192.168.10.1`) AND router links administratively UP (`R1:g0/1`).',
          'Use `✉ Send` (`LAPTOP1` → `SRV1`) to watch one letter cross dotted Wi-Fi waves and solid Ethernet cables in sequence.',
        ],
        tryItSteps: [
          'On `LAPTOP1` Terminal run `wifi connect OFFICE-WiFi office2026` (or Configure → Wireless Client).',
          'On `R1` bring up `g0/1` (`interface g0/1` → `no shutdown`).',
          'Set `PC1` Default Gateway = `192.168.10.1`, then verify `LAPTOP1` `✉ Send` to `SRV1` and `curl http://intranet.office.local/` on `PC1`.',
        ],
        commands: [
          { cmd: 'LAPTOP1> wifi connect OFFICE-WiFi office2026', note: 'Associate wlan0 to AP1 WPA2 network' },
          { cmd: 'R1(config-if)# interface g0/1 -> no shutdown', note: 'Enable LAN-to-Server router port' },
          { cmd: 'PC1> route add default gw 192.168.10.1', note: 'Configure PC1 gateway to R1' },
          { cmd: 'PC1> curl http://intranet.office.local/', note: 'Verify DNS resolution + HTTP 200 OK' },
        ],
        labId: 'L21',
      },
      {
        id: '7.2',
        code: '7.2',
        title: 'Branch Office Full-Stack Troubleshooting',
        durationMin: 6,
        level: 'Advanced',
        mode: 'troubleshooting',
        summary: 'Use the Cisco top-to-bottom / bottom-up OSI method to fix VLAN isolation (L2), NAT/PAT (L3), and HTTP ACL blocking (L4).',
        analogy: 'Like diagnosing why a branch PC cannot open a website: first check if the office wall jack is plugged into the right floor VLAN, next check the edge NAT translator, and finally check the security firewall.',
        keyPoints: [
          'Always troubleshoot Layer 2 (`show vlan brief`) before Layer 3 routing/NAT, because wrong access VLANs block even local gateway ARP.',
          'Upstream `ISP` routers do not have return routes for private RFC 1918 subnets (`192.168.10.0/24`), so edge `FW1` needs Overload NAT on `g0/1`.',
          'Even after ICMP pings succeed, an L4 ACL rule (`tcp dport 80 drop`) can still block web browsing (`curl`).',
        ],
        tryItSteps: [
          'Test `✉ Send` (`PC1` → `WEB1`) first to observe early failure on `PC1` due to `S1:p1` being isolated in VLAN 20.',
          'On `S1` move `p1` into VLAN 10 (`interface p1` → `switchport access vlan 10`).',
          'On `FW1` remove the HTTP deny rule (`show access-lists` → `no access-list 1`) and enable NAT (`ip nat inside source overload g0/1 192.168.10.0/24`).',
        ],
        commands: [
          { cmd: 'S1(config-if)# switchport access vlan 10', note: 'Rejoin PC1 port p1 to VLAN 10' },
          { cmd: 'FW1(config)# no access-list 1', note: 'Remove TCP/80 block rule from FW1' },
          { cmd: 'FW1(config)# ip nat inside source overload g0/1 192.168.10.0/24', note: 'Translate private LAN onto WAN g0/1' },
          { cmd: 'PC1> curl http://203.0.113.80/', note: 'Confirm end-to-end web reachability' },
        ],
        labId: 'L22',
      },
    ],
  },
  {
    id: 'MOD-8', number: 8, title: 'Module 8: Follow the Packet', status: 'available',
    subtitle: 'Optional advanced track: diagnose a support ticket using packet evidence.', badge: '1 Troubleshooting Lab',
    lessons: [{
      id: '8.1', code: '8.1', title: 'One PC Offline?', durationMin: 8, level: 'Advanced', mode: 'troubleshooting', labId: 'L23',
      summary: 'PC1 can reach PC2, but only PC2 can reach the server. Find the difference and prove the repair.',
      analogy: 'Compare two journeys to the same address: where do their paths first differ?',
      keyPoints: ['A working path is a useful control.', 'A repair is not complete until the original working paths still pass.'],
      tryItSteps: ['Reproduce the ticket before changing anything.', 'Compare packet traces for the same destination from each PC. Predict one change.', 'Apply the change and retest both PCs. Use Check to verify your result.'],
      commands: [{ cmd: 'ping 192.168.2.80', note: 'Compare the server probe from each PC.' }],
    }],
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

export function findNextUnfinishedLesson(
  modules: CourseModule[],
  progress: Record<string, LabProgressRecord>,
  trackFilter: 'all' | 'learning' | 'troubleshooting',
): CourseLesson | null {
  for (const mod of modules) {
    if (mod.status !== 'available') continue;
    for (const lesson of mod.lessons) {
      if (!lesson.labId) continue;
      if (trackFilter !== 'all' && lesson.mode !== trackFilter) continue;
      if (!progress[lesson.labId]?.completed) {
        return lesson;
      }
    }
  }
  return null;
}
