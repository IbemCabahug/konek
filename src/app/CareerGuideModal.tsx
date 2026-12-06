import { useState } from 'react';

export interface JobRequirementItem {
  skill: string;
  konekCoverage: string;
  jobUse: string;
}

export interface ErrorDecoderItem {
  error: string;
  meaning: string;
  firstCheck: string;
}

export interface InterviewQaItem {
  q: string;
  a: string;
}

export const JOB_REQUIREMENTS: JobRequirementItem[] = [
  {
    skill: 'IPv4 CIDR & Subnetting (/24–/30)',
    konekCoverage: 'Module 0 (B03), Module 1 (L02) & Subnet Drill',
    jobUse: 'Assign host IPs, calculate usable ranges, and catch overlapping masks on tickets.',
  },
  {
    skill: 'Ethernet Switching, VLANs, Trunks & STP',
    konekCoverage: 'Module 1 (L01), Module 2 (L06–L09), Module 6 (L18)',
    jobUse: 'Verify access port VLANs, 802.1Q uplinks, Root Bridge elections, and port-security alerts.',
  },
  {
    skill: 'Default Gateways, Static Routes & OSPF',
    konekCoverage: 'Module 0 (B02), Module 1 (L03–L05), Module 4 (L13–L14)',
    jobUse: 'Diagnose one-way routing outages, asymmetric return paths, and OSPF neighbor drops.',
  },
  {
    skill: 'DHCP, DNS, HTTP & CLI Diagnostics',
    konekCoverage: 'Module 3 (L08–L11) & OSI PDU Inspector',
    jobUse: 'Pinpoint whether failures occur at L1/L2 (link/ARP), L3 (ping/tracert), or DNS/port 80.',
  },
  {
    skill: 'Firewall ACLs, NAT/PAT, Wi-Fi & IPv6',
    konekCoverage: 'Module 4 (L12), Module 5 (L15–L17), Module 7 (L21–L22)',
    jobUse: 'Read firewall deny rules, verify edge PAT translations, WPA2 auth, and dual-stack forwarding.',
  },
  {
    skill: 'Cisco IOS Workflow & Safe Habits',
    konekCoverage: 'Module 0 (B04) + CDP / write memory / reload',
    jobUse: 'Navigate >, #, (config)# safely, map neighbors via CDP, and save configs before reload.',
  },
];

export const BEYOND_SIMULATOR_TOPICS: string[] = [
  'Physical cabling & rack basics: RJ45 Cat6 punch-downs, fiber LC/SC patch cords, SFP transceivers, and console cables.',
  'Live operations & remote access: encrypted SSH/SCP management, Syslog servers, SNMP monitoring, and NTP clock sync.',
  'Packet capture & certs: opening `.pcap` files in Wireshark, ticketing escalation notes, CompTIA Network+, and Cisco CCNA 200-301.',
];

export const ERROR_DECODER_ITEMS: ErrorDecoderItem[] = [
  {
    error: 'Network is unreachable',
    meaning: 'The sending host or router has no route (connected, static, or gateway) covering that destination IP.',
    firstCheck: 'Check host Default Gateway (`ipconfig`) or `show ip route` on the router.',
  },
  {
    error: 'Request timed out',
    meaning: 'Packet went out, but no reply came back within the timer (often missing return route or silent drop).',
    firstCheck: 'Check return static routes (`R2` -> LAN 10), run `tracert`, or inspect `Packets` trace log.',
  },
  {
    error: 'Destination host/net unreachable',
    meaning: 'ARP failed locally (peer disconnected/wrong VLAN/offline) or a router actively rejected the route.',
    firstCheck: 'Check cable link, `show vlan brief`, and interface admin UP status.',
  },
  {
    error: 'acl-deny (Firewall drop)',
    meaning: 'A firewall rule blocked that protocol or TCP/UDP port on forward/output evaluation.',
    firstCheck: 'Open Firewall Terminal -> `show access-lists` and check rule order/protocol.',
  },
  {
    error: 'auth-fail (Wi-Fi)',
    meaning: 'Client `wlan0` SSID or WPA2 passphrase does not match the Access Point, or AP radio is off.',
    firstCheck: 'Run `show wireless` on AP1 and reconnect with `wifi connect <SSID> <passphrase>`.',
  },
  {
    error: 'err-disabled (Port Security)',
    meaning: 'Switch port security violation mode `shutdown` disabled the port after exceeding max MACs.',
    firstCheck: 'Run `show port-security` on the switch, remove rogue host, then `no shutdown` on that port.',
  },
  {
    error: 'DNS failed / NXDOMAIN / UDP/53 unreachable',
    meaning:
      'No DNS server configured means the host needs a resolver IP. Timed out means no usable reply arrived; NXDOMAIN means the domain does not exist; DNS port unreachable (UDP/53) means the DNS listener is off (whereas a real DNS REFUSED code generally indicates policy refusal).',
    firstCheck: 'Verify host DNS Server IP (`ipconfig`), the network path, and SRV1 DNS listener/A-records in Configure.',
  },
  {
    error: 'Connection refused / HTTP 404',
    meaning:
      'A ping succeeds when an ICMP echo reply returns. Connection refused means the TCP connection attempt was rejected (check the service and target port); HTTP 404 means the HTTP server responded that the requested resource was unavailable.',
    firstCheck: 'Enable HTTP server (port 80) in SRV1 Configure or test `curl http://<host>/`.',
  },
];

export const INTERVIEW_QA: InterviewQaItem[] = [
  {
    q: '1. What happens step-by-step when you type http://web.example.test/ in a browser?',
    a: 'If the IP is unknown, the host checks DNS cache and sends a UDP/53 DNS query. With the server IP, it checks its subnet mask: local targets use ARP directly, remote targets ARP for the Default Gateway. Then the host opens a TCP 3-way handshake (SYN, SYN/ACK, ACK) to port 80 and sends an HTTP GET request.',
  },
  {
    q: '2. What is the difference between a Switch and a Router?',
    a: 'A Layer 2 Switch forwards frames using MAC addresses and VLAN tables inside one or more separate Layer 2 VLAN broadcast domains. A Layer 3 Switch can also route between VLANs, while a Router operates at Layer 3 using IP addresses and routing tables to connect different subnets.',
  },
  {
    q: '3. What do ARP and NDP do?',
    a: 'ARP (IPv4) and NDP Neighbor Solicitation/Advertisement (IPv6) resolve a known on-link IP address to a physical Layer 2 MAC address so Ethernet or Wi-Fi frames can be addressed.',
  },
  {
    q: '4. How do OSI Layers 2 and 3 change as a packet crosses a Router?',
    a: 'Layer 3 source and destination IP addresses remain end-to-end (unless NAT rewrites them), while TTL decreases by 1 at each router. Layer 2 source and destination MAC headers are stripped and rewritten for each hop.',
  },
  {
    q: '5. How many usable host IPs are in /24, /26, and /30 subnets?',
    a: '/24 has 254 usable hosts (block 256); /26 has 62 usable hosts (mask 255.255.255.192, block 64); /30 has 2 usable hosts (mask 255.255.255.252), commonly used on point-to-point router links.',
  },
  {
    q: '6. Why do we use VLANs and 802.1Q Trunks?',
    a: 'Each VLAN is a separate Layer 2 broadcast domain, and one Layer 2 switch can carry several VLANs. An 802.1Q trunk carries multiple VLANs over one uplink cable using a 4-byte VLAN tag header (on common Cisco trunk defaults the native VLAN is sent untagged, though supported platforms can tag it by configuration).',
  },
  {
    q: '7. Why is Spanning Tree Protocol (STP) required in switched networks?',
    a: 'Redundant switch links create Layer-2 loops where broadcast frames circle endlessly (broadcast storm) and destabilize MAC tables. STP elects a Root Bridge and blocks redundant ports until a failover is needed.',
  },
  {
    q: '8. Why is Overload NAT/PAT needed on a home or branch edge router?',
    a: 'Private RFC 1918 IPv4 addresses (192.168.x.x, 10.x.x.x) are not routable on the public Internet. PAT translates many internal private IP:port pairs onto one public WAN IP with connection tracking.',
  },
  {
    q: '9. When do you choose Static Routes vs OSPF?',
    a: 'Static routes fit small stub networks or fixed default gateways. Dynamic protocols like OSPF automatically learn topology changes and reroute traffic around failed links using lowest link cost.',
  },
  {
    q: '10. How do Ping and Traceroute complement each other during troubleshooting?',
    a: 'Ping tests whether two endpoints have bidirectional reachability, while Traceroute uses incrementing TTL values (TTL=1, 2, 3...) to reveal the exact hop where a packet stops or loses its return path.',
  },
];

export function CareerGuideModal({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<'roadmap' | 'decoder' | 'qa'>('roadmap');

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Entry-Level Networking Career and Reference Guide"
    >
      <div className="modal-box" style={{ maxWidth: 540 }}>
        <div className="mode-card-head">
          <strong>Career &amp; Troubleshooting Guide</strong>
          <span className="pill ok">Offline Ref</span>
        </div>

        <div className="row">
          <button
            className={tab === 'roadmap' ? 'active' : ''}
            onClick={() => setTab('roadmap')}
            style={{ minHeight: 36, padding: '4px 10px' }}
          >
            Job Roadmap
          </button>
          <button
            className={tab === 'decoder' ? 'active' : ''}
            onClick={() => setTab('decoder')}
            style={{ minHeight: 36, padding: '4px 10px' }}
          >
            Error Decoder
          </button>
          <button
            className={tab === 'qa' ? 'active' : ''}
            onClick={() => setTab('qa')}
            style={{ minHeight: 36, padding: '4px 10px' }}
          >
            Interview Q&amp;A
          </button>
        </div>

        {tab === 'roadmap' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="muted">
              Core technical skills expected for <strong>Help Desk L2 / NOC Tier-1 / Junior Network Technician</strong> roles mapped to KONEK:
            </div>
            <div className="cmd-table">
              {JOB_REQUIREMENTS.map((item) => (
                <div key={item.skill} className="cmd-row" style={{ marginBottom: 4 }}>
                  <strong style={{ fontSize: 12 }}>{item.skill}</strong>
                  <span className="lesson-code">{item.konekCoverage}</span>
                  <span className="muted">{item.jobUse}</span>
                </div>
              ))}
            </div>
            <div className="lesson-analogy">
              <strong style={{ fontSize: 12 }}>Beyond this simulator (next steps for job readiness)</strong>
              <ul style={{ margin: '4px 0 0', paddingLeft: 16 }}>
                {BEYOND_SIMULATOR_TOPICS.map((t, i) => (
                  <li key={i} style={{ marginBottom: 3, fontSize: 12 }}>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {tab === 'decoder' && (
          <div className="cmd-table" style={{ gap: 8 }}>
            {ERROR_DECODER_ITEMS.map((item) => (
              <div
                key={item.error}
                className="cmd-row"
                style={{ paddingBottom: 6, borderBottom: '1px solid var(--border)' }}
              >
                <code className="mono">{item.error}</code>
                <span style={{ fontSize: 12 }}>{item.meaning}</span>
                <span className="muted">Check first: {item.firstCheck}</span>
              </div>
            ))}
          </div>
        )}

        {tab === 'qa' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="muted">Tap any common entry-level interview question to reveal a clear answer:</div>
            {INTERVIEW_QA.map((item) => (
              <details key={item.q} className="format-guide">
                <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{item.q}</summary>
                <div style={{ marginTop: 4 }}>{item.a}</div>
              </details>
            ))}
          </div>
        )}

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
