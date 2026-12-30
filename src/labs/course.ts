import type { LabProgressRecord } from './types';

export interface CourseCommandNote {
  cmd: string;
  note: string;
}

export interface LessonCheckpoint {
  question: string;
  options: [string, string, string];
  correct: 0 | 1 | 2;
  explanation: string;
}

export interface CourseLesson {
  id: string;
  code: string;
  title: string;
  durationMin: number;
  level?: 'Beginner' | 'Intermediate' | 'Advanced';
  mode?: 'learning' | 'troubleshooting';
  summary: string;
  analogy: string;
  keyPoints: string[];
  tryItSteps: string[];
  observe: string;
  checkpoint: LessonCheckpoint;
  practice?: string;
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
    title: 'Module 0 · Start with two computers',
    subtitle: 'Connect a cable, give each computer an address and follow a message through a router.',
    status: 'available',
    badge: '4 labs',
    lessons: [
      {
        id: '0.1',
        code: '0.1',
        labId: 'B01',
        practice: 'In a blank Sandbox, add two PCs and connect them. Try 192.168.5.1/24 and 192.168.5.2/24. Send a ping, unplug the cable and compare the results.',
        title: 'Your first cable and ping',
        durationMin: 4,
        level: 'Beginner',
        mode: 'learning',
        summary: 'Connect two computers. Send a small message called a ping and look for a reply.',
        observe: 'Find PC1 and PC2. The socket for a network cable is called a port. Each PC has one called eth0.',
        analogy: 'A ping is like calling “Can you hear me?” and listening for “Yes!”',
        keyPoints: [
          'An Ethernet cable joins the two computers. Each needs its own number, called an IP address.',
          'Here, /24 means the first three numbers tell you the local network. Both start with 192.168.1. The last number tells the PCs apart.',
          'KONEK slows down the trip so you can watch. The time you see here is simulated.',
        ],
        tryItSteps: [
          'Tap Connect, then PC1 and PC2. Join their eth0 ports.',
          'Open PC1 → Configure. Enter 192.168.1.1/24 on eth0 and apply it. Give PC2 the address 192.168.1.2/24.',
          'Tap Ping, then PC1 and PC2. Look for a reply. Open PC1 → Terminal and type ipconfig to see its address.',
        ],
        commands: [
          { cmd: 'ipconfig', note: 'Find the address on this PC.' },
          { cmd: 'ping 192.168.1.2', note: 'From PC1, ask PC2 to reply.' },
        ],
        checkpoint: {
          question: 'What did the successful ping show?',
          options: ['Both PCs have internet access.', 'PC1 received an answer from PC2.', 'Both PCs have the same address.'],
          correct: 1,
          explanation: 'The test message reached PC2 and a reply came back. This test stays on the cable between the PCs.',
        },
      },
      {
        id: '0.2',
        code: '0.2',
        labId: 'B02',
        title: 'How a message reaches another network',
        durationMin: 5,
        level: 'Beginner',
        mode: 'learning',
        summary: 'Help H1 send a message to H2 through a router.',
        observe: 'Follow the cables from H1 to H2. Try Ping before you change anything. Where does the trip stop?',
        analogy: 'The switch moves mail inside a building. The router takes mail from one building to another.',
        keyPoints: [
          'A packet is a small bundle of data. A switch joins nearby devices. A router moves packets between networks. H1 uses a nearby router as its way out, called the default gateway.',
          'The OSI model gives these jobs names. Layer 1 carries signals. Layer 2 uses a local address (MAC) for the next stop. Layer 3 uses an IP address for the destination.',
          'An Ethernet frame carries the IP packet. At R1 the frame changes for the next cable. The packet still names H2 as its destination.',
        ],
        tryItSteps: [
          'On H1, open Configure and find Default gateway.',
          'Enter 192.168.10.1 and tap Set gateway. This is R1’s address on H1’s network.',
          'Send again from H1 to H2. In Packets, compare the addresses on each side of R1.',
        ],
        commands: [
          { cmd: 'ipconfig', note: 'Check H1’s gateway.' },
          { cmd: 'tracert 192.168.20.20', note: 'On H1, look for R1 and H2. A switch does not count as a router hop.' },
        ],
        checkpoint: {
          question: 'Where does H1 send the packet for H2 first at the IP level?',
          options: ['Its gateway, R1', 'A web server', 'Straight to H2 without a router'],
          correct: 0,
          explanation: 'H2 is on a different network. S1 passes the frame along to H1’s gateway, R1.',
        },
      },
      {
        id: '0.3',
        code: '0.3',
        labId: 'B03',
        practice: 'Before opening Subnet Drill, predict which /26 group contains 192.168.50.130. Check your answer in the calculator. Which two addresses in the group are reserved?',
        title: 'Split one network into smaller groups',
        durationMin: 7,
        level: 'Beginner',
        mode: 'learning',
        summary: 'Use the part after the slash to decide which addresses belong together.',
        observe: 'Start with 192.168.50.0/24. The last number can run from 0 to 255. Find .10 and .70 in that range.',
        analogy: 'Imagine a room with 256 numbered seats. Divide it into four rooms with 64 seats each.',
        keyPoints: [
          'A subnet is a group of addresses. The number after the slash is the prefix. A bigger prefix leaves fewer addresses in each group.',
          'Going from /24 to /25 cuts the group in half. Going to /26 halves it again. The four groups run from .0 to .63, .64 to .127, .128 to .191 and .192 to .255.',
          'In each /26, the first address names the group. The last is for a message to the whole group (broadcast). That leaves 62 addresses for devices. The mask is 255.255.255.192.',
        ],
        tryItSteps: [
          'Look at R1 in Configure. Its ports use .1 and .65. Find the group for each.',
          'On H1 apply 192.168.50.10/26 and set its gateway to 192.168.50.1.',
          'On H2 apply 192.168.50.70/26 and set its gateway to 192.168.50.65. Send from H1 to H2 and look for R1 on the path.',
        ],
        commands: [
          { cmd: 'ipconfig', note: 'Compare each PC’s address, mask and gateway.' },
          { cmd: 'ping 192.168.50.70', note: 'Try this from H1.' },
        ],
        checkpoint: {
          question: 'Which group contains 192.168.50.70/26?',
          options: ['.0 to .63', '.128 to .191', '.64 to .127'],
          correct: 2,
          explanation: 'A /26 group has 64 addresses. The second group starts at .64 and ends at .127.',
        },
      },
      {
        id: '0.4',
        code: '0.4',
        labId: 'B04',
        title: 'Tell a router what to do',
        durationMin: 6,
        level: 'Beginner',
        mode: 'learning',
        summary: 'Read the prompt in Terminal and turn on one router port.',
        observe: 'Open R1 → Terminal. The text before the cursor is the prompt. It tells you which commands you can use.',
        analogy: 'Think of the prompt as a sign above a door. Each room has different tools.',
        keyPoints: [
          'Type one command at a time. R1> lets you look around. After enable, R1# gives you more control.',
          'R1(config)# lets you change the router. R1(config-if)# lets you change one port, also called an interface.',
          'KONEK understands a small set of Cisco IOS commands. Type ? for help. Port names may differ on real devices.',
        ],
        tryItSteps: [
          'Run show ip interface brief. Find g0/1. Administratively down means someone turned the port off.',
          'Type enable, then configure terminal, then interface g0/1. Watch the prompt change each time.',
          'Enter ip address 10.1.2.1 255.255.255.0, then no shutdown, then end.',
          'Run show ip interface brief again. Check the address and link, then send from PC1 to SRV1.',
        ],
        commands: [
          { cmd: 'enable', note: 'Enter privileged mode.' },
          { cmd: 'configure terminal', note: 'Open the router settings.' },
          { cmd: 'interface g0/1', note: 'Select one port.' },
          { cmd: 'ip address 10.1.2.1 255.255.255.0', note: 'Set its address and mask.' },
          { cmd: 'no shutdown', note: 'Turn the port on.' },
          { cmd: 'end', note: 'Return to R1#.' },
          { cmd: 'show ip interface brief', note: 'Compare the ports.' },
        ],
        checkpoint: {
          question: 'Which prompt tells you that you are changing one port?',
          options: ['R1>', 'R1(config-if)#', 'R1(config)#'],
          correct: 1,
          explanation: 'The letters “if” stand for interface. Check the port you selected before changing it.',
        },
      },
    ],
  },
  {
    id: 'MOD-1',
    number: 1,
    title: 'Module 1 · Local networks and routes',
    subtitle: 'See how switches find devices and how routers pass messages between networks.',
    status: 'available',
    badge: '5 labs',
    lessons: [
      {
        id: '1.1',
        code: '1.1',
        labId: 'L01',
        title: 'How a switch learns where to send a message',
        durationMin: 6,
        level: 'Beginner',
        mode: 'learning',
        summary: 'Watch a computer find a nearby address and a switch learn which port to use.',
        observe: 'Find the missing cable. After you connect it, compare the first ping with the next one.',
        analogy: 'Someone asks the whole room, “Who has this number?” One person answers. The switch remembers where the answer came from.',
        keyPoints: [
          'A computer uses Address Resolution Protocol (ARP) to find the local MAC address for a nearby IPv4 address. It saves the answer for a while.',
          'A switch learns the sender’s MAC address on the port where a frame arrives. For a known destination it can use just the right port.',
          'If it has not learned the destination yet, it sends copies out the other eligible ports in the same group. This is called flooding.',
        ],
        tryItSteps: [
          'Connect S1 port p2 to H2 port eth0.',
          'Open Configure on each PC. Apply 192.168.10.10/24 on H1 and 192.168.10.20/24 on H2.',
          'Send from H1 to H2. In Packets, find the ARP question, the answer and then the ping.',
          'Send again. Check arp -a on H1 and show mac address-table on S1. Compare what each device remembers.',
        ],
        commands: [
          { cmd: 'arp -a', note: 'On H1, match IP addresses to MAC addresses.' },
          { cmd: 'show mac address-table', note: 'On S1, match MAC addresses to ports.' },
        ],
        checkpoint: {
          question: 'What does the switch learn from an incoming frame?',
          options: ['Where the sender is connected', 'What a website is called', 'Which IP address to give a new PC'],
          correct: 0,
          explanation: 'The switch remembers the sender’s MAC address and the port it came through. H1 keeps its own IP-to-MAC list.',
        },
      },
      {
        id: '1.2',
        code: '1.2',
        labId: 'L02',
        title: 'Two neighbors cannot talk',
        durationMin: 5,
        level: 'Beginner',
        mode: 'troubleshooting',
        summary: 'Two PCs share a switch. Find out why their messages fail.',
        observe: 'Both cables are connected. Try Ping from H1 to H2 and read the message before changing anything.',
        analogy: 'Two houses can share a road even if the delivery labels put them on different streets.',
        keyPoints: [
          'A working cable tells you signals can travel. A computer still needs to decide where to send the message.',
          'With /24, compare the first three numbers of each address. A PC needs a route to reach a different network.',
        ],
        tryItSteps: [
          'Read ipconfig on both PCs. Write down each address and mask.',
          'Decide whether each PC would try local delivery or look for a router. Check the intended addresses in the lab hints if needed.',
          'Change one setting, then send from each PC to the other. Explain what changed.',
        ],
        commands: [
          { cmd: 'ipconfig', note: 'Compare the address, mask and gateway on each PC.' },
          { cmd: 'ping 192.168.10.10', note: 'Test H1 from H2.' },
        ],
        checkpoint: {
          question: 'Both PCs used /24. Why could the first ping still fail?',
          options: ['A switch needs a web server.', 'Every pair of PCs needs a router.', 'The network parts of their addresses differed.'],
          correct: 2,
          explanation: 'The mask tells each PC which part to compare. The PCs started in different networks and had no route between them.',
        },
      },
      {
        id: '1.3',
        code: '1.3',
        labId: 'L03',
        practice: 'In a blank Sandbox, connect two PCs to different ports on a router. Choose two different /24 networks. Give each PC its own address and a gateway. Can you get replies both ways?',
        title: 'Connect two local networks',
        durationMin: 6,
        level: 'Beginner',
        mode: 'learning',
        summary: 'Give each computer a way to reach the other side of R1.',
        observe: 'Follow the cable from each PC to R1. Each side needs a router address in its own group.',
        analogy: 'A router has a door on each street. Each computer uses the door on its own street.',
        keyPoints: [
          'A default gateway is the nearby router a computer uses when it has no more specific route.',
          'When H1 does not know the gateway’s MAC address, it first sends an ARP question to everyone on the local network. R1 answers.',
          'H1 then sends a frame to R1 carrying a ping for H2. R1 makes a new frame for the next link and reduces the packet’s remaining hop limit (TTL) by one.',
        ],
        tryItSteps: [
          'In R1 → Configure, set g0/0 to 192.168.10.1/24 and g0/1 to 192.168.20.1/24. Turn both ports on.',
          'Set H1’s gateway to 192.168.10.1 and H2’s to 192.168.20.1.',
          'Send from H1 to H2. In Packets, find the first ARP request. Then compare the local and destination addresses on the ping.',
        ],
        commands: [
          { cmd: 'ipconfig', note: 'Check the gateway on each PC.' },
          { cmd: 'show ip interface brief', note: 'Check both ports on R1.' },
          { cmd: 'arp -a', note: 'On H1, look for the gateway after the ping.' },
        ],
        checkpoint: {
          question: 'H1 has no saved MAC address for R1. What goes out first?',
          options: ['An ARP question to the local network', 'A ping frame directly to H2’s MAC address', 'A web request to R1'],
          correct: 0,
          explanation: 'H1 asks the local network for R1’s MAC address. Once R1 answers, H1 can send the ping frame to it.',
        },
      },
      {
        id: '1.4',
        code: '1.4',
        labId: 'L04',
        title: 'Give replies a way home',
        durationMin: 6,
        level: 'Beginner',
        mode: 'learning',
        summary: 'Add directions to each router so a message and its answer can both travel.',
        observe: 'Look at the link between R1 and R2. Find each router’s end of that link.',
        analogy: 'A visitor needs directions to your house and a way home. The two trips can take different roads.',
        keyPoints: [
          'A routing table lists where to send packets. A static route is a direction you enter yourself.',
          'The next hop is the next router on the way. When several routes match, the most specific one wins.',
          'A reply needs a working path back. The return path can be different from the way out.',
        ],
        tryItSteps: [
          'On both routers, run show ip route. Look for the network on the far side.',
          'On R1, enter enable and configure terminal. Run the first ip route command below, then end.',
          'On R2, enter enable and configure terminal. Run the second ip route command, then end.',
          'Check both tables again. Send from H1 to H2 and back.',
        ],
        commands: [
          { cmd: 'show ip route', note: 'C means directly connected. S marks a static route.' },
          { cmd: 'ip route 192.168.20.0 255.255.255.0 10.0.0.2', note: 'On R1, send traffic for H2’s network to R2.' },
          { cmd: 'ip route 192.168.10.0 255.255.255.0 10.0.0.1', note: 'On R2, send traffic for H1’s network to R1.' },
        ],
        checkpoint: {
          question: 'A ping reaches H2, but H2’s reply has no way home. What will H1 see?',
          options: ['A successful reply', 'No reply before the timer runs out', 'A new automatic static route'],
          correct: 1,
          explanation: 'H1 waits for an answer. A timeout alone cannot tell you which direction failed.',
        },
      },
      {
        id: '1.5',
        code: '1.5',
        labId: 'L05',
        title: 'Where did the ping stop?',
        durationMin: 5,
        level: 'Beginner',
        mode: 'troubleshooting',
        summary: 'A connection across two networks stopped working. Use the packet trail to find out why.',
        observe: 'Send from H1 to H2. Read the last event in Packets and find the device that reported it.',
        analogy: 'When a road closes, a map may stop showing it as a usable route.',
        keyPoints: [
          'A port has two useful clues. The administrative state tells you whether someone enabled it. The link state tells you whether the connection works.',
          'Check the route list too. A connected network may disappear from the list when its link goes down.',
        ],
        tryItSteps: [
          'Record the last place the ping reached.',
          'Compare R1’s port settings and routes. Look for a difference that explains the failed trip.',
          'Keep the existing addresses. Make one repair and test in both directions.',
        ],
        commands: [
          { cmd: 'show ip interface brief', note: 'Compare the settings and live links on R1.' },
          { cmd: 'show ip route', note: 'Look for both local networks.' },
        ],
        checkpoint: {
          question: 'What does “administratively down” mean?',
          options: ['The address is already in use.', 'The computer is waiting for a web page.', 'The port was turned off in its settings.'],
          correct: 2,
          explanation: 'A setting turned the port off. After enabling it, check that the cable and the other end work too.',
        },
      },
    ],
  },
  {
    id: 'MOD-2',
    number: 2,
    title: 'Module 2 · Groups and paths on switches',
    subtitle: 'Separate groups with VLANs, connect them and prevent loops.',
    status: 'available',
    badge: '4 labs',
    lessons: [
      {
        id: '2.1',
        code: '2.1',
        labId: 'L06',
        title: 'Make two groups on one switch',
        durationMin: 5,
        level: 'Intermediate',
        mode: 'learning',
        summary: 'Put three PCs into two separate groups and see who can talk.',
        observe: 'Try sending from H1 to H2 and H3 before you change the switch.',
        analogy: 'Imagine two classrooms sharing a building. A question asked in one room stays in that room.',
        keyPoints: [
          'A virtual local area network (VLAN) lets one switch keep groups apart. An access port connects a device to one group.',
          'Here all three PCs have similar addresses on purpose. An ARP question in one VLAN cannot reach a PC in the other VLAN.',
        ],
        tryItSteps: [
          'On S1, open Configure and set ports p1 and p2 to access VLAN 10.',
          'Set p3 to access VLAN 20. Leave all PC addresses alone.',
          'Send from H1 to H2, then H3. In Packets, look for which PC hears H1’s ARP question.',
        ],
        commands: [
          { cmd: 'show vlan brief', note: 'On S1, check which ports belong together.' },
          { cmd: 'arp -a', note: 'On H1, see whose local addresses it learned.' },
        ],
        checkpoint: {
          question: 'Why can H1 reach H2 but not H3?',
          options: ['H3 needs a different web browser.', 'H3 is in a separate VLAN.', 'H1 can only talk to one PC at a time.'],
          correct: 1,
          explanation: 'H1’s local question stays inside VLAN 10. H3 is in VLAN 20, even though its address looks local.',
        },
      },
      {
        id: '2.2',
        code: '2.2',
        labId: 'L07',
        title: 'Share one cable between VLANs',
        durationMin: 8,
        level: 'Intermediate',
        mode: 'learning',
        summary: 'Carry two groups over one cable so a router can pass messages between them.',
        observe: 'Find the single cable from S1 to R1. It has to carry traffic for both VLAN 10 and VLAN 20.',
        analogy: 'A shared delivery truck carries boxes with colored labels. At the other end, each label points to the right door.',
        keyPoints: [
          'A trunk is a link shared by several VLANs. An 802.1Q tag says which VLAN a frame belongs to. The native VLAN usually travels without a tag.',
          'R1 divides one port into virtual ports called subinterfaces. Each has a matching VLAN tag and a gateway address. This setup is called router-on-a-stick.',
        ],
        tryItSteps: [
          'On S1 enter enable, configure terminal and interface p3. Run switchport mode trunk, then switchport trunk allowed vlan 10,20 and end.',
          'On R1 enter enable and configure terminal. Select interface g0/0, type no shutdown, then exit. Leave this main port without an IP address.',
          'Enter interface g0/0.10, then encapsulation dot1q 10 and ip address 192.168.10.1 255.255.255.0. Type exit.',
          'Enter interface g0/0.20, then encapsulation dot1q 20 and ip address 192.168.20.1 255.255.255.0. Type end. Send from H1 to H2.',
        ],
        commands: [
          { cmd: 'show interfaces trunk', note: 'Check the VLANs allowed on S1.' },
          { cmd: 'show ip interface brief', note: 'On R1, find the two gateway addresses.' },
        ],
        checkpoint: {
          question: 'How does R1 tell which group a frame came from on this shared cable?',
          options: ['The cable color', 'The time the frame arrived', 'The VLAN tag'],
          correct: 2,
          explanation: 'Both groups share one port. Their tags let R1 match each frame to a subinterface.',
        },
      },
      {
        id: '2.3',
        code: '2.3',
        labId: 'L09',
        title: 'Keep messages from going in circles',
        durationMin: 6,
        level: 'Intermediate',
        mode: 'learning',
        summary: 'Find the spare path in a triangle of switches. Watch it move when you change the main switch.',
        observe: 'Wait for the links to settle. Find the port marked BLK before making any changes.',
        analogy: 'A road crew closes one side of a loop to through traffic. It can reopen that road if another one closes.',
        keyPoints: [
          'Copies of a message can go around a loop over and over. Spanning Tree Protocol (STP) keeps a loop-free path by blocking selected ports.',
          'Switches exchange short messages called BPDUs. The one with the lowest bridge ID becomes the starting point, called the root. A lower priority number wins here.',
        ],
        tryItSteps: [
          'Run show spanning-tree on S1, S2 and S3. Find the root and write down which port is blocked.',
          'On S1 enter enable, configure terminal, spanning-tree priority 4096 and end, one line at a time.',
          'Wait for the links to settle again. Compare the root and blocked port with your notes. Send from H1 to H2.',
        ],
        commands: [
          { cmd: 'show spanning-tree', note: 'Look for the root and compare blocked and forwarding ports.' },
          { cmd: 'spanning-tree priority 4096', note: 'KONEK shortcut in global configuration mode for this single tree.' },
        ],
        checkpoint: {
          question: 'Why is a port blocked even when all the cables work?',
          options: ['To keep messages from looping', 'Because the blocked cable is broken', 'To stop the root from receiving any traffic'],
          correct: 0,
          explanation: 'The extra link would let frames circle the triangle. STP keeps a spare path available without a loop.',
        },
      },
      {
        id: '2.4',
        code: '2.4',
        labId: 'L24',
        title: 'Let a switch route between groups',
        durationMin: 7,
        level: 'Intermediate',
        mode: 'learning',
        summary: 'Use one switch to connect two VLANs without a separate router.',
        observe: 'Find L3SW1 between H1 and H2. Compare the gateway each PC expects with the switch’s addresses.',
        analogy: 'Each group gets its own door to the same hallway. The switch takes messages from one door to the other.',
        keyPoints: [
          'A Layer 3 switch can move messages inside a VLAN and route packets between VLANs.',
          'A switch virtual interface (SVI) gives a VLAN a gateway address. It needs an active port in that VLAN. Routing starts off on this KONEK switch.',
        ],
        tryItSteps: [
          'Open L3SW1 → Configure. Turn on IP Routing.',
          'Create an SVI for VLAN 10 with 192.168.10.1/24. Create another for VLAN 20 with 192.168.20.1/24. Make sure both are enabled.',
          'In Terminal run show ip route. Look for both networks marked C. Send from H1 to H2.',
        ],
        commands: [
          { cmd: 'ip routing', note: 'Enable routing in global configuration mode.' },
          { cmd: 'interface vlan 10', note: 'Select VLAN 10’s virtual interface.' },
          { cmd: 'show ip route', note: 'After end, check the connected networks.' },
        ],
        checkpoint: {
          question: 'Which address should H1 in VLAN 10 use as its gateway?',
          options: ['H2’s address', 'The VLAN 20 gateway', 'The switch’s VLAN 10 address'],
          correct: 2,
          explanation: 'The gateway must be reachable inside H1’s own VLAN. The switch can then route toward VLAN 20.',
        },
      },
    ],
  },
  {
    id: 'MOD-3',
    number: 3,
    title: 'Module 3 · Trace a path and find a website',
    subtitle: 'Follow replies, borrow an address and ask a server for a page.',
    status: 'available',
    badge: '3 labs',
    lessons: [
      {
        id: '3.1',
        code: '3.1',
        labId: 'L08',
        title: 'Follow the replies with traceroute',
        durationMin: 6,
        level: 'Intermediate',
        mode: 'troubleshooting',
        summary: 'Find out why H1 cannot complete a trip through two routers to H2.',
        observe: 'Run tracert 192.168.20.20 on H1. Record which numbered stops answer and where you see a star.',
        analogy: 'Send one traveler a single stop away, the next two stops away, and so on. Each one tries to send a note home.',
        keyPoints: [
          'Each test has a limit called Time to Live (TTL). A router subtracts one. When the limit reaches zero, the router can send a Time Exceeded message back.',
          'A star means the reply did not arrive in time. A reply can be lost or blocked even if the test got through. Later stops may still answer.',
        ],
        tryItSteps: [
          'Compare the first missing reply with the path in Packets.',
          'Check both routers’ route lists. Follow the trip to H2 and then work backward toward H1.',
          'Make one repair. Trace again and look for answers from R1, R2 and H2. Test a ping each way.',
        ],
        commands: [
          { cmd: 'tracert 192.168.20.20', note: 'Start on H1.' },
          { cmd: 'show ip route', note: 'Check both routers for a path in each direction.' },
        ],
        checkpoint: {
          question: 'What does a star in this trace tell you for sure?',
          options: ['The router is off.', 'No expected reply arrived in time.', 'No later stop can answer.'],
          correct: 1,
          explanation: 'The timer expired. Check the path in both directions and compare other tests before deciding why.',
        },
      },
      {
        id: '3.2',
        code: '3.2',
        labId: 'L10',
        title: 'Get an address automatically with DHCP',
        durationMin: 5,
        level: 'Intermediate',
        mode: 'learning',
        summary: 'Have a server give two computers different addresses.',
        observe: 'Run ipconfig on each PC. Find the empty address fields before asking for an address.',
        analogy: 'A hotel desk gives each guest a free room for a while. Two guests should not get the same room.',
        keyPoints: [
          'A DHCP server gives out addresses from a list called a pool. A borrowed address is called a lease. The server can also give out a mask, gateway and DNS settings.',
          'Watch the four messages. The PC asks (Discover), the server offers (Offer), the PC chooses (Request) and the server confirms (ACK).',
          'In KONEK, start a request yourself. If it times out, fix the problem and ask again.',
        ],
        tryItSteps: [
          'On SRV1 open Configure. Enable DHCP with the range 192.168.10.50 to 192.168.10.60.',
          'Run ipconfig /renew on H1 and then on H2. Look for DHCPACK on each PC.',
          'Run ipconfig on H2. On H1 type ping followed by a space and H2’s new address. Compare the addresses with SRV1’s leases.',
        ],
        commands: [
          { cmd: 'ipconfig /renew', note: 'Ask the server for an address.' },
          { cmd: 'ipconfig', note: 'Read the address and mask the PC is using.' },
        ],
        checkpoint: {
          question: 'The request timed out before you turned on the server. What should you do in KONEK?',
          options: ['Run ipconfig /renew again.', 'Give both PCs the same address.', 'Turn off the switch.'],
          correct: 0,
          explanation: 'In this simulator a timed-out request has stopped. Ask again and look for the server’s confirmation.',
        },
      },
      {
        id: '3.3',
        code: '3.3',
        labId: 'L11',
        practice: 'Try a second name for the same server. Add an A record for shop.konek.test, then test the name and request the home page. Which result tells you the name lookup worked?',
        title: 'Find a website by name',
        durationMin: 7,
        level: 'Intermediate',
        mode: 'learning',
        summary: 'Look up a web address, then compare a page that exists with one that is missing.',
        observe: 'H1 knows the site’s name. Find SRV1’s address. It handles both the name lookup and the website.',
        analogy: 'A contact list turns a friend’s name into a phone number. You still have to call to ask a question.',
        keyPoints: [
          'The Domain Name System (DNS) looks up names. An A record gives an IPv4 address. KONEK sends this question using UDP on port 53.',
          'A port number tells a computer which service to contact. UDP sends a message without setting up a connection. TCP starts a connection and keeps data in order.',
          'Here the browser uses TCP port 80 to ask for a page using HTTP. A 200 means the request worked. A 404 means the server answered but this page was missing.',
        ],
        tryItSteps: [
          'On SRV1 add the DNS A record web.konek.test pointing to 192.168.10.50. Enable HTTP on port 80.',
          'Set H1’s DNS server to 192.168.10.50. Run nslookup web.konek.test on H1 and compare the answer.',
          'On H1 run curl http://web.konek.test/ and then curl http://web.konek.test/missing. Compare the first line of each reply.',
        ],
        commands: [
          { cmd: 'nslookup web.konek.test', note: 'Check the name before requesting a page.' },
          { cmd: 'curl http://web.konek.test/', note: 'Request the home page.' },
          { cmd: 'curl http://web.konek.test/missing', note: 'Request a missing page. Older saves may use web.konek.local.' },
        ],
        checkpoint: {
          question: 'The second page returns 404. Did H1 reach the web server?',
          options: ['No, DNS did not answer.', 'No, the cable is unplugged.', 'Yes, the server replied.'],
          correct: 2,
          explanation: 'The 404 came from the web server. The connection worked even though the requested page was missing.',
        },
      },
    ],
  },
  {
    id: 'MOD-4',
    number: 4,
    title: 'Module 4 · Wi-Fi and automatic routes',
    subtitle: 'Join a wireless network and watch routers share directions.',
    status: 'available',
    badge: '3 labs',
    lessons: [
      {
        id: '4.1',
        code: '4.1',
        labId: 'L12',
        title: 'Join Wi-Fi and reach a wired PC',
        durationMin: 5,
        level: 'Intermediate',
        mode: 'learning',
        summary: 'Connect H1 by radio, then ask the wired server for an address.',
        observe: 'Find the dotted link between H1 and AP1. Check wifi status on H1 before you start.',
        analogy: 'An access point is a doorway from the wireless side of a room to the wired side.',
        keyPoints: [
          'An access point (AP) connects wireless devices to the local network. The network name is its SSID. This lab uses a WPA2 password.',
          'Joining Wi-Fi and getting an IP address are separate steps. Joining alone does not guarantee internet access.',
        ],
        tryItSteps: [
          'On H1 run wifi connect KONEK-Lab konek2026. Run wifi status to confirm the connection.',
          'Run ipconfig /renew. Check the address on wlan0, the wireless port.',
          'Send from H1 to H2. Watch the message travel first by radio and then by cable.',
        ],
        commands: [
          { cmd: 'wifi status', note: 'Check H1’s wireless link.' },
          { cmd: 'show wireless', note: 'On AP1, check the network name and connected devices.' },
          { cmd: 'ipconfig /renew', note: 'Request an address after joining.' },
        ],
        checkpoint: {
          question: 'H1 has joined Wi-Fi. What is still missing before it can ping H2 in this lab?',
          options: ['An IP address', 'A second access point', 'A cable from H1 to H2'],
          correct: 0,
          explanation: 'Joining connects H1 to the local network. DHCP gives it an address for the next step.',
        },
      },
      {
        id: '4.2',
        code: '4.2',
        labId: 'L13',
        title: 'Let routers share directions with RIP',
        durationMin: 6,
        level: 'Intermediate',
        mode: 'learning',
        summary: 'Let two routers learn about each other’s networks without typing each route.',
        observe: 'Compare show ip route on R1 and R2. Which network can each router already reach directly?',
        analogy: 'Neighbors tell each other which places they can reach. Each person adds those directions to a map.',
        keyPoints: [
          'RIPv2 is a routing protocol. Routers send updates to neighbors and use hop counts to compare paths. Fewer hops are better.',
          'A route marked R was learned by RIP. In [120/2], 120 rates the route source and 2 is KONEK’s path cost.',
          'KONEK turns on RIP for all configured IPv4 links and sends updates every four simulated seconds. Real Cisco IOS setups also select networks. Normal RIP updates are about 30 seconds apart.',
        ],
        tryItSteps: [
          'On R1 enter enable, configure terminal, router rip, version 2 and end, one command at a time.',
          'Repeat on R2. Wait a few simulated seconds with playback running.',
          'Look for R in each route list. Send between H1 and H2 in both directions.',
        ],
        commands: [
          { cmd: 'show ip protocols', note: 'Check whether RIP is running.' },
          { cmd: 'show ip route', note: 'Look for a new route marked R.' },
        ],
        checkpoint: {
          question: 'A new route marked R appeared. Where did it come from?',
          options: ['The computer’s DNS settings', 'A neighboring router using RIP', 'A cable plugged directly into that network'],
          correct: 1,
          explanation: 'RIP passed directions from one router to the other. Connected routes use C and manual static routes use S.',
        },
      },
      {
        id: '4.3',
        code: '4.3',
        labId: 'L14',
        title: 'Find a backup path with OSPF',
        durationMin: 8,
        level: 'Intermediate',
        mode: 'learning',
        summary: 'Close one path and watch the routers find another way to H2.',
        observe: 'Find the triangle of routers. Trace two possible paths from R1 to R3 before turning on routing updates.',
        analogy: 'When one road closes, a driver can use a map to choose another open road.',
        keyPoints: [
          'OSPF stands for Open Shortest Path First. Routers share link information to build a map. Each link has a cost. The path with the lowest total cost wins.',
          'R2 and R3 already share information in Area 0. KONEK uses a simplified greeting to show FULL (simulated). Real OSPF also synchronizes the routers’ maps.',
          'In KONEK one command starts OSPF on configured IPv4 links. On Cisco IOS you also choose which links participate in the area.',
        ],
        tryItSteps: [
          'On R1 enter enable, configure terminal, router ospf 1 and end. Wait for two neighbors.',
          'Find the route to 192.168.20.0/24. Note the outgoing port and send from H1 to H2.',
          'Turn off that router-to-router port on R1. Wait for a new route. Compare the port and test again.',
          'Turn the original port back on before Check lab. It tests the backup on a separate copy.',
        ],
        commands: [
          { cmd: 'show ip ospf neighbor', note: 'Look for two neighbors on R1.' },
          { cmd: 'show ip route', note: 'Compare the route marked O before and after the change.' },
        ],
        checkpoint: {
          question: 'Why can the ping work again after one link goes down?',
          options: ['OSPF repairs the broken cable.', 'The destination changes its address.', 'The routers find a path through the third router.'],
          correct: 2,
          explanation: 'OSPF uses the updated map to find another working path. It needs a connected alternative.',
        },
      },
    ],
  },
  {
    id: 'MOD-5',
    number: 5,
    title: 'Module 5 · Firewalls, shared addresses and IPv6',
    subtitle: 'See which messages get through and how replies find their way home.',
    status: 'available',
    badge: '3 labs',
    lessons: [
      {
        id: '5.1',
        code: '5.1',
        labId: 'L15',
        title: 'Let the web page through but block ping',
        durationMin: 6,
        level: 'Advanced',
        mode: 'learning',
        summary: 'Test two kinds of traffic to the same server and compare the results.',
        observe: 'From H1, ping 192.168.20.50 and request its home page. Check that both work first.',
        analogy: 'A door guard has a list of rules. Different kinds of deliveries can get different answers.',
        keyPoints: [
          'A firewall checks traffic against rules. An access control list (ACL) is an ordered list of rules. The first matching rule decides what happens. If none match, the default action applies.',
          'Ping uses ICMP echo messages. Here the website uses TCP port 80. A rule can stop one and let the other through.',
        ],
        tryItSteps: [
          'On FW1 type enable, configure terminal, access-list deny icmp any any and end, one line at a time.',
          'Send from H1 to SRV1. In Packets, find the drop on FW1 and read the reason.',
          'On H1 run curl http://192.168.20.50/. Compare the web reply with the failed ping.',
        ],
        commands: [
          { cmd: 'access-list deny icmp any any', note: 'KONEK shortcut in firewall configuration mode.' },
          { cmd: 'show access-lists', note: 'Check the order of the rules on FW1.' },
          { cmd: 'curl http://192.168.20.50/', note: 'Ask for the home page from H1.' },
        ],
        checkpoint: {
          question: 'Ping failed. How can you tell whether this website still works?',
          options: ['Repeat only the ping.', 'Assume the server is off.', 'Request the page and read its reply.'],
          correct: 2,
          explanation: 'A firewall can block ping alone. Asking for the page tests the service you actually need.',
        },
      },
      {
        id: '5.2',
        code: '5.2',
        labId: 'L16',
        title: 'Share one outside address with NAT',
        durationMin: 7,
        level: 'Advanced',
        mode: 'learning',
        summary: 'Give replies from the outside server a way back to H1.',
        observe: 'Compare H1’s private address with R1’s outside address. The outside router has no route to H1’s private network.',
        analogy: 'An office can share one phone number. Someone keeps track of which desk should get each return call.',
        keyPoints: [
          'Network Address Translation (NAT) changes an address in a packet. Here R1 replaces H1’s private source address with its own outside address.',
          'Port Address Translation (PAT) tracks different conversations sharing that address. R1 uses this record to send each reply to the right device.',
          'The outside addresses in this lab are examples. Traffic stays inside KONEK.',
        ],
        tryItSteps: [
          'On R1 enter enable and configure terminal. Run the ip nat command below. Type end to return to R1#.',
          'Send from H1 to SRV1. On H1 run curl http://198.51.100.50/.',
          'On R1 run show ip nat translations right away. Compare Inside Local and Inside Global. If the entry expired, request the page again.',
        ],
        commands: [
          { cmd: 'ip nat inside source overload g0/1 192.168.10.0/24', note: 'KONEK shortcut to share the address on g0/1.' },
          { cmd: 'show ip nat translations', note: 'Check which inside address R1 used and what it became.' },
        ],
        checkpoint: {
          question: 'How does R1 know who should receive a web reply?',
          options: ['It asks every PC to accept it.', 'It looks up the saved translation.', 'It uses the website’s name alone.'],
          correct: 1,
          explanation: 'PAT keeps a record of each conversation, including addresses and port numbers.',
        },
      },
      {
        id: '5.3',
        code: '5.3',
        labId: 'L17',
        title: 'Reach another network with IPv6',
        durationMin: 7,
        level: 'Advanced',
        mode: 'learning',
        summary: 'Set an IPv6 address and see which nearby device helps H1 reach H2.',
        observe: 'Look for both kinds of addresses on H1. IPv4 uses dots. IPv6 uses groups separated by colons.',
        analogy: 'Two delivery services can use the same roads. Each has its own way to write an address.',
        keyPoints: [
          'A device using IPv4 and IPv6 together is called dual-stack. The 2001:db8 addresses here are reserved for examples.',
          'IPv6 uses Neighbor Discovery to find a nearby device’s local address. A question is called a Neighbor Solicitation and the answer is a Neighbor Advertisement.',
          'For a remote destination, H1 asks about its nearby router. It cannot ask H2 directly across the router.',
        ],
        tryItSteps: [
          'On R1 run enable, configure terminal, ipv6 unicast-routing and end. This turns on IPv6 forwarding in KONEK.',
          'On H2 apply 2001:db8:2::20/64 on eth0. Set its IPv6 gateway to 2001:db8:2::1.',
          'On H1 run ping 2001:db8:2::20 and ndp -a. Find 2001:db8:1::1. Check the questions and replies in Packets.',
          'From H2, ping 2001:db8:1::10 to test the other direction.',
        ],
        commands: [
          { cmd: 'ping 2001:db8:2::20', note: 'Use IPv6 to reach H2 from H1.' },
          { cmd: 'ndp -a', note: 'See which nearby IPv6 devices H1 has learned about.' },
        ],
        checkpoint: {
          question: 'Why does H1’s neighbor list show R1 when you ping H2?',
          options: ['H1 sends through its nearby router.', 'H2 has changed its IP to R1’s.', 'IPv6 needs an IPv4 address to work.'],
          correct: 0,
          explanation: 'R1 is the next stop on H1’s link. R1 looks up H2 on the other link.',
        },
      },
    ],
  },
  {
    id: 'MOD-6',
    number: 6,
    title: 'Module 6 · Protect a port and solve outages',
    subtitle: 'Limit a switch port, then investigate problems with more than one cause.',
    status: 'available',
    badge: '3 labs',
    lessons: [
      {
        id: '6.1',
        code: '6.1',
        labId: 'L18',
        title: 'Limit a port to one local address',
        durationMin: 6,
        level: 'Advanced',
        mode: 'learning',
        summary: 'Let a switch learn one device address, then see what happens when another appears.',
        observe: 'Find H1’s cable on S1. Check show port-security before you set a limit.',
        analogy: 'A sign-in sheet has space for one name. The sheet can limit names, but it cannot prove who wrote one.',
        keyPoints: [
          'Port security can limit how many source MAC addresses a switch port learns. A MAC address can be copied, so this does not prove a person’s identity.',
          'Restrict drops traffic from extra addresses and counts violations. Shutdown disables the port. Remove the cause before turning it back on.',
          'KONEK accepts no shutdown to recover here. On Cisco IOS, manual recovery typically uses shutdown followed by no shutdown.',
        ],
        tryItSteps: [
          'On S1 enter enable, configure terminal and interface p1.',
          'Run the three switchport commands below. Type end to return to S1#.',
          'Send from H1 to SRV1. Run show port-security on S1 and look at the learned count for p1.',
          'Check lab tries another address on a copy of your network. Read the evidence. Try shutdown mode on a second run to compare.',
        ],
        commands: [
          { cmd: 'switchport port-security', note: 'Start tracking addresses on this port.' },
          { cmd: 'switchport port-security maximum 1', note: 'Allow one address.' },
          { cmd: 'switchport port-security violation restrict', note: 'Block extra addresses while keeping the port open.' },
          { cmd: 'show port-security', note: 'After end, inspect the port on S1.' },
        ],
        checkpoint: {
          question: 'What happens to the first device when an extra address appears in restrict mode?',
          options: ['The port shuts down.', 'The first device loses its IP address.', 'It can keep using the port.'],
          correct: 2,
          explanation: 'Restrict drops traffic from the extra address. Shutdown would disable the whole port.',
        },
      },
      {
        id: '6.2',
        code: '6.2',
        labId: 'L19',
        title: 'The office server is unreachable',
        durationMin: 9,
        level: 'Advanced',
        mode: 'troubleshooting',
        summary: 'Restore both ping and the website. Look for a second problem if only one test recovers.',
        observe: 'From H1, test SRV1 at 192.168.20.50 in two ways. Record the result of each test.',
        analogy: 'A delivery can get stuck on the road or be turned away at the door. Solving one problem may reveal another.',
        keyPoints: [
          'Ping asks for an ICMP reply. A web request here needs a TCP connection. These are separate tests.',
          'Follow the last successful step of each test. After every change, check what now works and what still fails.',
        ],
        tryItSteps: [
          'Try the two commands below. Follow the traffic in Packets.',
          'Compare the routes on the devices along the way. Try one change based on what you see.',
          'Repeat both tests. Inspect any remaining drop before making another change.',
        ],
        commands: [
          { cmd: 'ping 192.168.20.50', note: 'Test for an echo reply on H1.' },
          { cmd: 'curl http://192.168.20.50/', note: 'Ask for the web page on H1.' },
          { cmd: 'show ip route', note: 'On each router, look for directions to the server and back.' },
        ],
        checkpoint: {
          question: 'A ping now succeeds, but the page still fails. What should you check next?',
          options: ['Change the working PC address again.', 'Look at what happened to the web traffic.', 'Assume every service works.'],
          correct: 1,
          explanation: 'The successful echo shows one working path. Follow the web request to see how TCP port 80 is handled.',
        },
      },
      {
        id: '6.3',
        code: '6.3',
        labId: 'L20',
        title: 'Two ways to reach one server',
        durationMin: 9,
        level: 'Advanced',
        mode: 'troubleshooting',
        summary: 'Restore access to the same server over IPv4 and IPv6.',
        observe: 'H1 and SRV1 each have two kinds of addresses. Record the result for each one separately.',
        analogy: 'Two bus lines share a road. One can be running while the other is out of service.',
        keyPoints: [
          'IPv4 and IPv6 have separate addresses and routes. A working test for one cannot prove the other works.',
          'Follow the packet out and look for a path back. Compare what each router sees as the source address.',
        ],
        tryItSteps: [
          'On H1 try an IPv4 ping, an IPv4 web request and an IPv6 ping.',
          'Follow each failed trip through R1 and the outside router. Check where replies would go.',
          'Make one change at a time. Repeat all three tests before you finish.',
        ],
        commands: [
          { cmd: 'ping 198.51.100.50', note: 'Check IPv4 from H1.' },
          { cmd: 'curl http://198.51.100.50/', note: 'Check the web page over IPv4.' },
          { cmd: 'ping 2001:db8:2::50', note: 'Check IPv6 from H1.' },
        ],
        checkpoint: {
          question: 'The website works over IPv4. What tells you the IPv6 path also works?',
          options: ['An answer to the IPv6 ping', 'Another IPv4 web reply', 'Seeing a cable connected'],
          correct: 0,
          explanation: 'An IPv4 web reply only tests IPv4. An IPv6 echo reply tests the other path.',
        },
      },
    ],
  },
  {
    id: 'MOD-7',
    number: 7,
    title: 'Module 7 · Office networks',
    subtitle: 'Bring a small office online and investigate a branch website outage.',
    status: 'available',
    badge: '2 labs',
    lessons: [
      {
        id: '7.1',
        code: '7.1',
        labId: 'L21',
        title: 'Connect a small office',
        durationMin: 9,
        level: 'Advanced',
        mode: 'learning',
        summary: 'Help a laptop and a wired PC reach the office server.',
        observe: 'Trace the two paths to SRV1. Find where the laptop and desktop start sharing the same path.',
        analogy: 'People arrive at the office by different doors, then use the same hallway to reach the meeting room.',
        keyPoints: [
          'The laptop joins through AP1. PC1 plugs into S1. Both use R1 to reach the server’s network.',
          'Testing an address checks delivery. Requesting the site by name also checks the name lookup and the web service.',
        ],
        tryItSteps: [
          'On LAPTOP1 run wifi connect OFFICE-WiFi office2026. Confirm with wifi status.',
          'On R1 enter enable, configure terminal, interface g0/1, no shutdown and end.',
          'On PC1 open Configure. Under Default gateway enter 192.168.10.1 and tap Set gateway.',
          'Send from LAPTOP1 to SRV1. On PC1 run curl http://intranet.office.test/ and look for 200 OK.',
        ],
        commands: [
          { cmd: 'wifi status', note: 'Check the laptop’s link.' },
          { cmd: 'ipconfig', note: 'On PC1, check the gateway and DNS server.' },
          { cmd: 'curl http://intranet.office.test/', note: 'On PC1, request the site. Older saves may use intranet.office.local.' },
        ],
        checkpoint: {
          question: 'The laptop can ping the server by address. What does the PC’s web test also check?',
          options: ['Whether the laptop received an address by DHCP', 'Name lookup and the web service on PC1’s path', 'Whether PC1 has joined Wi-Fi'],
          correct: 1,
          explanation: 'PC1 needs a working path, an answer for the site name and a reply from the web service.',
        },
      },
      {
        id: '7.2',
        code: '7.2',
        labId: 'L22',
        title: 'The branch website will not load',
        durationMin: 12,
        level: 'Advanced',
        mode: 'troubleshooting',
        summary: 'Find out why a branch PC cannot reach the website. Keep track of what each repair changes.',
        observe: 'From PC1, test WEB1 at 203.0.113.80. Start with the first place a message gets stuck.',
        analogy: 'To track a missing parcel, check the last place that saw it. After each repair, look for the next stop.',
        keyPoints: [
          'A single failed request can hide several problems. Change one thing and test again to find out whether the message travels farther.',
          'Reaching the next device, getting a reply from the server and loading a web page are three different pieces of evidence.',
        ],
        tryItSteps: [
          'Find PC1’s gateway using ipconfig. Test that address and then WEB1. Compare the results in Packets.',
          'Inspect the devices on the path in order. Check how a reply would reach PC1.',
          'Retest ping and the web request after each repair. Finish with a reply from WEB1 and a 200 OK.',
        ],
        commands: [
          { cmd: 'ipconfig', note: 'Read PC1’s address and gateway.' },
          { cmd: 'ping 203.0.113.80', note: 'Ask WEB1 for a reply.' },
          { cmd: 'curl http://203.0.113.80/', note: 'Ask WEB1 for the page.' },
        ],
        checkpoint: {
          question: 'Why repeat the same tests after each change?',
          options: ['To assign a new address each time', 'To teach the server a new name', 'To see which part of the trip changed'],
          correct: 2,
          explanation: 'You can see which repair helped, whether another fault remains and whether something that worked stopped working.',
        },
      },
    ],
  },
  {
    id: 'MOD-8',
    number: 8,
    title: 'Module 8 · Follow the packet',
    subtitle: 'Use a working computer to investigate a service ticket.',
    status: 'available',
    badge: '1 lab',
    lessons: [
      {
        id: '8.1',
        code: '8.1',
        labId: 'L23',
        title: 'One PC cannot reach the server',
        durationMin: 8,
        level: 'Advanced',
        mode: 'troubleshooting',
        summary: 'PC1 can reach PC2. Only PC2 reaches the server. Compare their trips and keep both working connections intact.',
        observe: 'Run the same server test from both PCs before touching any settings.',
        analogy: 'When two travelers start nearby and only one arrives, compare where each went first.',
        keyPoints: [
          'A working connection gives you an example to compare with the broken one.',
          'A repair is complete when the failed trip works and the original working trips still work too.',
        ],
        tryItSteps: [
          'Send from PC1 to PC2. Then test SRV1 from each PC.',
          'Compare the two server trips in Packets. Find the first difference and predict one change.',
          'Try the change. Repeat all three trips and use Check lab to confirm your results.',
        ],
        commands: [
          { cmd: 'ping 192.168.2.80', note: 'Test the same server from each PC.' },
          { cmd: 'ipconfig', note: 'Look for differences between the PCs.' },
        ],
        checkpoint: {
          question: 'PC1 now reaches SRV1. What else should you test?',
          options: ['PC1 to PC2 and PC2 to SRV1', 'Only PC1 to SRV1 again', 'Only the server’s own address'],
          correct: 0,
          explanation: 'The two original working trips let you check for accidental changes elsewhere.',
        },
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
