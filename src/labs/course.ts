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
  observe?: string;
  checkpoint?: string;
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
        summary: 'Connect two computers with a cable and check that each can reach the other. This check is called a ping.',
        observe: 'Two computers at a workbench need to share a connection. Find PC1 and PC2 on the canvas. Each has one Ethernet port named eth0, and there is no cable yet.',
        analogy: 'Think of a cable as the road, an IP address as the street address, and `ping` as mailing a postcard that asks "Are you home?" so the other PC mails back "Yes!"',
        keyPoints: [
          'The cable carries signals. An Internet Protocol (IP) address identifies a device for delivery. A local connection can use either Ethernet (a cable) or Wi-Fi (radio).',
          'These two computers need addresses in the same IPv4 subnet, a group of IP addresses that can communicate locally. To reach a different subnet, they need a route.',
          'An IPv4 address with `/24` (`255.255.255.0`) means the first three numbers (like `192.168.1.x`) identify the street, and the last number identifies the house.',
          'A ping sends an Internet Control Message Protocol (ICMP) echo request and waits for a reply. On this cable, Address Resolution Protocol (ARP) finds the destination’s Media Access Control (MAC) address.',
          'Latency is travel time for data. Ping can measure the time for a request and reply. Packet loss means some probes did not return. Bandwidth is the link’s capacity, while throughput is the amount of useful data it actually carries over time.',
        ],
        tryItSteps: [
          'Tap `Connect`, then tap `PC1` and `PC2` to link `eth0 ↔ eth0`.',
          'Tap `PC1` → `Configure` tab and apply `192.168.1.1/24`; repeat on `PC2` with `192.168.1.2/24`.',
          'Tap `✉ Send` on the top bar, then tap `PC1` and `PC2` to watch the animated letter travel across the wire!',
        ],
        checkpoint: 'After the ping succeeds, explain what the cable, IPv4 addresses, and ping reply each tell you.',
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
        observe: 'The office server is on another local network. Find H1 and H2 and follow their links to R1. Try a ping from H1 before adding its gateway.',
        analogy: 'A Switch works like a mailroom inside one building (reading apartment numbers/MACs), while a Router is the post office connecting two different cities (reading ZIP codes/IPs).',
        keyPoints: [
          'The Open Systems Interconnection (OSI) model groups network jobs into layers. Layer 1 carries signals. Layer 2 moves Ethernet frames inside a local area network (LAN). Layer 3 routes IP packets between networks.',
          'An Ethernet frame can carry an IP packet. That packet can carry a TCP segment, a UDP datagram, or a message such as an ICMP echo request. In the simulator, the envelope follows a connectivity test.',
          'Whenever `H1` (`192.168.10.10`) sends to `H2` (`192.168.20.20`) in a different subnet, `H1` sends the frame to its Default Gateway (`R1`).',
          'Each router builds a new Ethernet frame for the next link. The source and destination IP addresses usually stay the same. Network Address Translation (NAT) can change them.',
        ],
        tryItSteps: [
          'Try `✉ Send` from `H1` to `H2` before configuring anything to see why an unrouted off-subnet packet fails immediately.',
          'Select `H1` → `Configure` and set Default Gateway to `192.168.10.1` (R1).',
          'Tap `✉ Send` (`H1` → `H2`) and open the `Packets` tab to match L2 MAC vs L3 IP fields.',
        ],
        checkpoint: 'Compare two hops in Packets. Which addresses identify the next device on this link, and which identify the endpoints?',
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
        observe: 'Two departments share one block of addresses, but each needs its own local network. Select R1 and compare the prefixes on its two ports.',
        analogy: 'Subnetting is like dividing one big office floor (256 desks in `/24`) into four smaller rooms of 64 desks each (`/26`) with doors (router interfaces) between rooms.',
        keyPoints: [
          'A `/24` prefix has 24 network bits and 8 host bits. Borrowing 2 bits makes `/26` (`255.255.255.192`), creating block sizes of `64`.',
          'The four `/26` blocks inside `192.168.50.0/24` are `.0–.63`, `.64–.127`, `.128–.191`, and `.192–.255`. In each block the first address names the network and the last is for broadcast, leaving 62 device addresses.',
          'Using `/24` instead of `/26` on a host causes subnet overlap and makes the host wrongly think remote peers are local.',
        ],
        tryItSteps: [
          'Notice `R1` already uses `192.168.50.1/26` on `g0/0` (first block) and `192.168.50.65/26` on `g0/1` (second block).',
          'Set `H1` `eth0` = `192.168.50.10/26` (Gateway `192.168.50.1`).',
          'Set `H2` `eth0` = `192.168.50.70/26` (Gateway `192.168.50.65`) and test with `✉ Send`!',
        ],
        checkpoint: 'With `/26`, are `.10` and `.70` on the same subnet? Predict what H1 would try if you accidentally set `/24`.',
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
        observe: 'A router port was left disabled during setup. Open R1’s Terminal and read the prompt before typing. `show ip interface brief` lets you see which port needs attention.',
        analogy: 'The command-line interface (CLI) is a place to type commands. Think of the letters and symbols before your cursor as a sign that tells you which room you are in. Different rooms have different commands.',
        keyPoints: [
          'User EXEC (`R1>`) only runs safe checks; type `enable` to enter Privileged EXEC (`R1#`).',
          'Type `configure terminal` (or `conf t`) to reach Global Config (`R1(config)#`), then `interface g0/1` for Port Config (`R1(config-if)#`).',
          'The router port in this exercise starts administratively down, meaning it is disabled in the configuration. Defaults depend on the device, interface type and saved settings. Check `show ip interface brief` and use `no shutdown` if the port should be enabled.',
          'KONEK implements a subset of Cisco IOS. Its short port labels, such as `p1` and `g0/1`, identify ports in the simulator. On real equipment, inspect the actual interface names first.',
        ],
        tryItSteps: [
          'Tap `R1` → `Terminal` and run `show ip interface brief` (`?` shows valid commands at every prompt).',
          'Enter `enable` → `configure terminal` → `interface g0/1`.',
          'Run `ip address 10.1.2.1 255.255.255.0`, then `no shutdown`, then `end`, and test `✉ Send` from `PC1` to `SRV1`!',
        ],
        checkpoint: 'How can you tell from the prompt whether you are about to edit one interface or the whole router?',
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
        observe: 'Two desks need to share a local network. Look for the missing link between H2 and S1. Then look at the address on each computer.',
        analogy: 'Imagine shouting a classmate\'s name across a quiet room ("Who has IP 192.168.10.20?") so they raise their hand (MAC address), while the switch writes down which desk each person sits at.',
        keyPoints: [
          'An Ethernet switch learns source MAC addresses on ingress ports and forwards unicast frames out only the learned port.',
          'Before sending an ICMP echo on the same subnet, a host checks its ARP cache and broadcasts an ARP request if unknown.',
          'When the hosts share a local network and agree the destination is on-link, they exchange frames through the switch. The switch forwards those frames without using a default gateway.',
        ],
        tryItSteps: [
          'Tap `Connect`, then tap `S1` and `H2` to link `S1:p2 ↔ H2:eth0`.',
          'Open `Configure` on `H1` (`192.168.10.10/24`) and `H2` (`192.168.10.20/24`).',
          'Tap `✉ Send` (`H1 → H2`) to watch the ARP broadcast followed by ICMP frames, then tap `Check Lab`.',
        ],
        checkpoint: 'In the first exchange, which address did H1 already know, and which address did ARP have to find?',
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
        observe: 'Both computers are plugged into S1. Try a ping before changing anything. Compare their addresses to explain why a good cable can still lead to a failed ping.',
        analogy: 'Two neighbors plugged into the same building hallway still will not knock directly if one thinks they live on 10th Street while the other is labeled 20th Street.',
        keyPoints: [
          'A host compares network bits (IP & mask) to decide whether a destination is on-link or needs a gateway.',
          'If a host believes the peer is off-subnet and has no default gateway configured, it reports "Network is unreachable" immediately.',
          'Restore the intended address and mask. In this lab, change the address. Widening a subnet mask can make unrelated destinations appear local and cause new failures.',
        ],
        tryItSteps: [
          'Try `✉ Send` (`H1 → H2`) or `ipconfig` on both hosts to see the subnet mismatch (`192.168.10.10/24` vs `192.168.20.20/24`).',
          'Select `H2` → `Configure` tab and change `eth0` IP to `192.168.10.20/24`.',
          'Re-run `✉ Send` (`H1 → H2`) and verify `✓ Delivered`.',
        ],
        checkpoint: 'Why did both switch links work even while the first ping failed?',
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
        observe: 'Two office networks need access to each other. Trace H1 and H2’s links to the two ports on R1 before entering any addresses.',
        analogy: 'A router sits between two neighborhoods with a front door in each (`g0/0` in LAN 10, `g0/1` in LAN 20) — houses in each neighborhood just need to know which door leads out.',
        keyPoints: [
          'Routers separate broadcast domains: ARP stays local to each LAN while routers forward IP packets across interfaces.',
          'A default gateway is the next router a host uses when no more specific route applies. In this lab, use the router interface on each host’s local subnet.',
          'A router replaces the Ethernet header and reduces IPv4 Time to Live (TTL) by one. The endpoint IP addresses stay the same here. Network Address Translation (NAT) can rewrite them elsewhere.',
        ],
        tryItSteps: [
          'Open `R1` Terminal (or Configure): set `g0/0` = `192.168.10.1/24` (`no shutdown`) and `g0/1` = `192.168.20.1/24` (`no shutdown`).',
          'Set Default Gateway on `H1` (`192.168.10.1`) and `H2` (`192.168.20.1`).',
          'Tap `✉ Send` (`H1 → H2`) to watch packets cross `S1` and `R1` to `H2`.',
        ],
        checkpoint: 'When H1 pings H2, why is the first frame addressed to R1’s MAC while the IP packet names H2?',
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
        observe: 'Two sites are joined by a link between R1 and R2. Inspect both routing tables and look for the remote site before adding directions.',
        analogy: 'Giving a driver directions to another town is only half the trip — the destination town also needs highway signs pointing back home for the return drive.',
        keyPoints: [
          'Routers derive connected routes from usable interfaces. For a remote subnet they need a matching static, dynamic or default route.',
          'Connectivity is two-way: a request reaching H2 still times out if R2 lacks a return route back to H1.',
          'Routers select the winning route by longest-prefix match (most specific subnet mask wins).',
        ],
        tryItSteps: [
          'On `R1` add route `192.168.20.0/24` via `10.0.0.2` (`ip route 192.168.20.0 255.255.255.0 10.0.0.2`).',
          'On `R2` add the symmetric return route `192.168.10.0/24` via `10.0.0.1`.',
          'Inspect `show ip route` on both routers and verify `✉ Send` (`H1 → H2`).',
        ],
        checkpoint: 'If R2 loses its route back to H1, what happens to the request and reply?',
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
        observe: 'A formerly working connection is down. Check where the failed ping stops, then compare R1’s two port states before touching the IP settings.',
        analogy: 'A closed tollbooth gate (`shutdown`) blocks cars completely AND removes that highway exit from the router\'s GPS map until reopened (`no shutdown`).',
        keyPoints: [
          'Physical link attachment alone is not enough: an interface with admin state DOWN drops frames and withdraws its connected route.',
          'Inspect both administrative state (up/down) and operational state (link + peer present) with CLI or Inspector.',
          '`no shutdown` enables the interface in the configuration. In this lab the attached link and peer already work, so the connected route returns as well.',
        ],
        tryItSteps: [
          'Tap `✉ Send` (`H1 → H2`) to see the packet drop at `R1` (`no usable route to 192.168.20.20`).',
          'Open `R1` Terminal and run `show ip interface brief` — spot `g0/1` marked `down`.',
          'Run `enable` → `conf t` → `interface g0/1` → `no shutdown`, then re-test `✉ Send`.',
        ],
        checkpoint: 'What evidence showed a disabled port, and what changed after you enabled it?',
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
          'A virtual local area network (VLAN) creates a separate local network on shared switches. The switch learns MAC addresses per VLAN and keeps broadcast and unknown unicast frames inside that VLAN.',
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
          'An 802.1Q trunk carries several VLANs on one link. By default, the native VLAN goes untagged and incoming untagged frames are assigned to it. Some equipment can tag the native VLAN too. Match both ends and check the allowed VLAN list.',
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
          'Spanning Tree Protocol (STP) switches exchange Bridge Protocol Data Units (BPDUs) to elect the root bridge. The lowest bridge ID wins, with the MAC address breaking ties between equal priorities in this lab.',
          'Each non-root switch chooses a root port toward the root bridge using path cost and tie-break rules. The root bridge has no root port. After a path failure, an alternate port can start forwarding when the switches converge.',
        ],
        tryItSteps: [
          'Run `show spanning-tree` on `S1`, `S2`, and `S3` to see `S3` currently winning with priority `16384`.',
          'On `S1` run `enable` → `conf t` → `spanning-tree priority 4096` so `S1` wins Root Bridge.',
          'Observe one amber `BLK` edge appear on canvas, then test `✉ Send` (`H1 → H2`).',
        ],
        commands: [
          { cmd: 'show spanning-tree', note: 'Inspect Root ID, Bridge ID, and port FWD/BLK roles' },
          { cmd: 'S1(config)# spanning-tree mode stp', note: 'KONEK shortcut for its single-tree STP model' },
          { cmd: 'S1(config)# spanning-tree priority 4096', note: 'KONEK shortcut to lower the bridge priority' },
          { cmd: 'S1(config)# no spanning-tree', note: 'KONEK shortcut. An existing Layer 2 loop prevents disabling STP.' },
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
          'IPv4 routing starts disabled on the KONEK Layer 3 switch. On real switches, check the platform and its running configuration before assuming a default.',
          'A Switch Virtual Interface (SVI) gives a VLAN a routed interface. In this lab its address is the hosts’ default gateway. Enable the SVI and make sure the VLAN has an active forwarding member port.',
          'A Layer 3 switch can route between VLANs internally. Router-on-a-Stick sends traffic to an external router over a shared trunk.',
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
          'Traceroute gives each probe a hop budget of 1, then 2, then 3; each forwarding router subtracts one, and the router that reduces the budget to zero can return ICMP Time Exceeded.',
          'A `*` means no expected response arrived before the traceroute wait expired. Filtering, rate limiting, packet loss, or a missing return route can all cause this, while later hops may still reply.',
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
        summary: 'Have a server give computers their network settings automatically using Dynamic Host Configuration Protocol (DHCP).',
        analogy: 'Instead of hand-writing name tags for 100 guests, a DHCP server acts like a hotel front desk handing out available room numbers automatically on arrival.',
        keyPoints: [
          'A host without an IP broadcasts DHCPDISCOVER on UDP 68 -> 67 inside its local Layer 2 broadcast domain.',
          'The server offers an available address (DHCPOFFER), the client requests the chosen offer (DHCPREQUEST), and the server confirms the lease (DHCPACK).',
          'DHCP leases can supply IPv4 address, mask, default gateway, and DNS server together.',
        ],
        tryItSteps: [
          'Select `SRV1` → `Configure` and enable the DHCP server with range `192.168.10.50` to `192.168.10.60`.',
          'On `H1` and `H2`, use the DHCP control in Configure or run `ipconfig /renew` in Terminal to request addresses.',
          'Run `ipconfig` on each host or open Leases on `SRV1`. Each host should receive a different address from `.50–.60`. Ping H2 from H1.',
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
        analogy: 'The Domain Name System (DNS) is like a contacts list. Look up a name to get an address, then contact the server to request a web page.',
        keyPoints: [
          'DNS returns records such as A for IPv4, AAAA for IPv6 and MX for mail servers. It supports both User Datagram Protocol (UDP) and TCP on port 53. KONEK models A lookups over UDP.',
          'The client first establishes a Transmission Control Protocol (TCP) connection on port 80 with SYN, SYN-ACK and ACK. Then it sends the Hypertext Transfer Protocol (HTTP) request.',
          'A `200 OK` means the page request worked. A `404 Not Found` means the server replied but could not find the page. Refusal or timeout can occur before any HTTP response.',
          'The `.test` suffix is reserved for testing. `.local` is reserved for link-local Multicast DNS use.',
        ],
        tryItSteps: [
          'Ensure `SRV1` has DNS (`web.konek.test` → `192.168.10.50`) and HTTP enabled in Configure.',
          'Select `H1` → `Configure` and set DNS Server to `192.168.10.50`.',
          'Run `nslookup web.konek.test` and `curl http://web.konek.test/` in `H1` Terminal.',
        ],
        commands: [
          { cmd: 'Configure H1 → DNS Server', note: 'Point H1 at SRV1 (192.168.10.50)' },
          { cmd: 'nslookup web.konek.test', note: 'Test virtual DNS A-record lookup' },
          { cmd: 'curl http://web.konek.test/', note: 'Fetch the root page (200). Try `/missing` to see a 404 response.' },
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
        analogy: 'A Wi-Fi access point (AP) is a doorway into a wired local network for nearby wireless devices. Internet access also needs a working connection beyond that network.',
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
          'Routing Information Protocol version 2 (RIPv2) measures a path by router hops. Cisco’s default administrative distance for RIP is 120. Administrative distance compares route sources, while the hop count compares routes learned by RIP.',
          'The KONEK shortcut `router rip` enables RIPv2 on configured links. Cisco IOS also uses `version 2` and `network` statements to choose participating networks.',
          'KONEK speeds up RIPv2 to one periodic update every 4 virtual seconds and expires unrefreshed routes after 14 virtual seconds (RFC 2453 describes a nominal 30-second periodic update and 180-second route timeout).',
          'Split horizon omits routes back out the interface they were learned from to prevent distance-vector loops.',
        ],
        tryItSteps: [
          'Enable RIPv2 on `R1` with `enable` → `configure terminal` → `router rip` → `version 2` → `end`, then repeat on `R2`.',
          'Wait a few seconds for simulation ticks, then run `show ip route` to verify `[R]` routes appear.',
          'Run `✉ Send` (`H1 → H2`) and confirm delivery.',
        ],
        commands: [
          { cmd: 'R1(config)# router rip', note: 'Enable RIPv2 on R1' },
          { cmd: 'R1(config-router)# version 2', note: 'Confirm version 2, the only version KONEK models' },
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
        analogy: 'Each router builds a map of open roads. When a road closes and the routers learn about it, they can work out a detour.',
        keyPoints: [
          'Open Shortest Path First (OSPF) routers exchange Hellos and Link-State Advertisements (LSAs) within Area 0 to build a shared topology map. Real OSPFv2 reaches Full after synchronizing link-state databases, whereas KONEK derives adjacency from Hello processing and labels the state FULL (simulated).',
          'Shortest Path First (SPF) chooses the path with the lowest total link cost. OSPFv2 runs directly over IPv4 using protocol number 89.',
          'KONEK models basic single-area adjacency, link-state updates and failover. On Cisco IOS a router process also needs participating interfaces configured for an area.',
        ],
        tryItSteps: [
          'Run `enable` → `configure terminal` → `router ospf 1` → `end` on `R1`. In this lab `R2` and `R3` already run OSPF.',
          'Check `show ip ospf neighbor` (`FULL (simulated)` state) and `show ip route` (`[O]` routes).',
          'Test `✉ Send` (`H1 → H2`). Disable R1’s current transit interface to H2 and test the alternate path after routes settle. Re-enable it before Check lab, which runs its own isolated failover test.',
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
          { cmd: 'FW1(config)# access-list deny icmp any any', note: 'KONEK shortcut to block forwarded ICMP' },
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
          'In this lab the upstream router lacks a return route to the private subnet. Network Address Translation (NAT) changes the source IP so replies can reach the edge router.',
          'Port Address Translation (PAT), also called NAT overload, lets multiple connections share one IP by tracking ports or other protocol identifiers. The lab’s `198.51.100.0/24` range represents an outside network and is reserved for documentation.',
          'Connection tracking (conntrack) reverses the translation automatically for returning reply packets.',
        ],
        tryItSteps: [
          'Open `R1` Terminal and run `enable` → `conf t` → `ip nat inside source overload g0/1 192.168.10.0/24`.',
          'Tap `✉ Send` (`H1 → SRV1`) and run `curl http://198.51.100.50/` on `H1`.',
          'Check `show ip nat translations` on `R1` to view active local-to-global port mappings.',
        ],
        commands: [
          { cmd: 'R1(config)# ip nat inside source overload g0/1 192.168.10.0/24', note: 'KONEK shortcut to enable PAT on the outside port g0/1' },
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
        analogy: 'A dual-stack device handles both IPv4 and IPv6. Think of two delivery services sharing the same roads while following different addressing rules.',
        keyPoints: [
          'IPv4 uses an ARP broadcast to find a local MAC address. For ordinary IPv6 address resolution, ICMPv6 Neighbor Solicitation goes to the target’s solicited-node multicast group. The neighbor sends back a Neighbor Advertisement.',
          '`ipv6 unicast-routing` enables IPv6 forwarding on this router. It forwards IPv6 packets between subnets without translating them to or from IPv4.',
          'Hosts and routers can run IPv4 and IPv6 simultaneously on the same Ethernet/Wi-Fi interfaces (dual-stack).',
          'The addresses starting with `2001:db8:` in this lab use an IPv6 prefix reserved for documentation and examples.',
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
          'Shutdown mode puts the port in the error-disabled state. Remove the cause first. On Cisco IOS, use `shutdown` followed by `no shutdown` to recover manually, or use configured recovery where supported. KONEK also accepts `no shutdown` alone here.',
        ],
        tryItSteps: [
          'Open `S1` Terminal and enter `enable` → `conf t` → `interface p1`.',
          'Run `switchport port-security`, `switchport port-security maximum 1`, and `switchport port-security violation restrict`.',
          'Verify `show port-security` and send a ping from H1 to SRV1. Check lab generates a second source MAC on a copy of this network to verify the violation without disabling your live port.',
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
          'Inspect `R1` (`show ip route` / `show ip ospf neighbor`) and enable OSPF (`enable` → `conf t` → `router ospf 1` → `end`).',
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
          'In this lab PAT gives IPv4 replies a reachable address because the simulated outside network has no route to the private subnet.',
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
          'Set `PC1` Default Gateway = `192.168.10.1`, then verify `LAPTOP1` can reach `SRV1` and run `curl http://intranet.office.test/` on `PC1` (use `.local` in an older saved lab).',
        ],
        commands: [
          { cmd: 'LAPTOP1> wifi connect OFFICE-WiFi office2026', note: 'Associate wlan0 to AP1 WPA2 network' },
          { cmd: 'R1(config-if)# interface g0/1 -> no shutdown', note: 'Enable LAN-to-Server router port' },
          { cmd: 'PC1> route add default gw 192.168.10.1', note: 'Configure PC1 gateway to R1' },
          { cmd: 'PC1> curl http://intranet.office.test/', note: 'Verify DNS name resolution and HTTP 200 OK' },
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
        summary: 'Restore web access by checking VLAN isolation, address translation and firewall rules.',
        analogy: 'Like diagnosing why a branch PC cannot open a website: first check if the office wall jack is plugged into the right floor VLAN, next check the edge NAT translator, and finally check the security firewall.',
        keyPoints: [
          'Start with evidence. You can work from the cable up, from the application down, compare with a working connection, or test a point in the middle. Here, a failed gateway ARP makes the local VLAN a useful place to start.',
          'This simulated ISP has no return route for `192.168.10.0/24`, so enable PAT on `FW1:g0/1`. The lab web server sits in `203.0.113.0/24`, a range reserved for documentation.',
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
