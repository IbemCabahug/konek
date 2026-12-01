# KONEK — Protocol Matrix & Traceability

**Updated:** 2026-12-01 (Milestone M1 complete)  
**Authoritative references:** `MASTER_PLAN.md` §12, `docs/references/INDEX.md`, `docs/references/M1-NETWORK.md`, `docs/references/M3-M5-PROTOCOLS.md`

| Feature ID | Source & Section | Model Rule / Limitation | Test Fixture / Suite | Status |
|---|---|---|---|---|
| `NET-IP-01` | RFC 791, RFC 4632 (`NET-05`), `M1-NETWORK.md` N01 | Strict IPv4 octet parsing, contiguous subnet mask validation (`0..32`), `>>> 0` unsigned math, rejects host network/broadcast for `<= /30` | `tests/ip-and-routing.test.ts`, `S11` | **Tested** |
| `NET-L2-01` | IEEE 802.1Q / 802.3 (`NET-06`, `NET-07`), `M1-NETWORK.md` N04 | Learning switch (`p1`–`p8`) learns source MAC on ingress, floods broadcast/unknown unicast except ingress, filters same-port egress, `300s` MAC aging | `tests/scenarios-s01-s14.test.ts` (`S01`, `S07`), `L01` | **Tested** |
| `NET-L2-02` | Project abstraction (`M1-NETWORK.md` N04, N08) | Explicit L2 switch cycle guard rejects switch loops until M3 STP; no invented Ethernet TTL | `tests/scenarios-s01-s14.test.ts` (`S12`) | **Tested** |
| `NET-ARP-01` | RFC 826 (`NET-01`), `M1-NETWORK.md` N03 | Resolves selected next-hop IPv4 on local broadcast domain, `60s` ARP cache aging, 3-retry `500ms` timeout, pending packet queue; routers do not relay ARP across LANs | `tests/scenarios-s01-s14.test.ts` (`S01`, `S02`, `S04`, `S05`), `L01` | **Tested** |
| `NET-LINK-01` | IEEE 802.3 (`NET-07`), `M1-NETWORK.md` N05 | Admin `up` and operational `operationalUp` tracked separately; frames drop if local/peer port is admin-down or unlinked | `tests/scenarios-s01-s14.test.ts` (`S04`, `S08`), `L05` | **Tested** |
| `NET-RTE-01` | RFC 1122 §3.3.1 (`NET-02`), RFC 1812 §§5.2, 5.3.1 (`NET-04`), `M1-NETWORK.md` N02, N06 | Hosts send on-link or to configured gateway; routers perform LPM over usable routes (`operationalUp`), decrement TTL, rewrite L2 MACs, preserve L3 addresses | `tests/ip-and-routing.test.ts` (`route-vectors.json`), `S03`, `S05`, `S06`, `S08`, `S09`, `L03`, `L04` | **Tested** |
| `NET-ICMP-01` | RFC 792 (`NET-03`), `M1-NETWORK.md` N07 | Correlated echo request/reply requiring valid return path; TTL exhaustion returns `time-exceeded`; missing route returns `dest-unreachable` (`net`) | `tests/scenarios-s01-s14.test.ts` (`S01`, `S06`, `S10`), `tests/cli.test.ts` | **Tested** |
| `NET-SIM-01` | `M1-NETWORK.md` N08, N09 | Deterministic discrete-event scheduler (`advanceTo`, `stepNext`), `10,000`-event / `5,000`-queue safety caps, `500`-entry causal `TraceEvent` log | `tests/scenarios-s01-s14.test.ts` (`S13`) | **Tested** |
| `NET-SER-01` | `M1-NETWORK.md` N09, `MASTER_PLAN.md` §4 | Versioned `konek` v1 JSON serialization + atomic validation (`<= 1 MB`, strict schema/IP/loop check) | `tests/scenarios-s01-s14.test.ts` (`S14`) | **Tested** |
| `NET-M3-SVC` | RFC 2131, RFC 1034/1035, RFC 768, RFC 9293, RFC 9110/9112 | DHCP, DNS, UDP/TCP, HTTP server/client (NetSim modules retained in `src/engine/`, CLI/UI exposure scheduled for Slice 3C) | — | **Planned (M3 3C)** |
| `NET-M3-TR` | RFC 1812 §5, RFC 792, `M3-M5-PROTOCOLS.md` | Incrementing TTL ICMP echo probes (`1..maxHops`, max `30`), correlates `time-exceeded`, `reply`, `dest-unreachable`, and `*` timeouts without inventing RTT | `tests/m3-vlan-traceroute.test.ts`, `L08` | **Tested** |
| `NET-M3-VLAN` | IEEE 802.1Q, `M3-M5-PROTOCOLS.md` | Per-VLAN MAC tables (`vlan\|mac`), access ports (untagged), 802.1Q trunk ports (native untagged, tagged allowed list, disallowed VLAN drop), and router dot1Q subinterfaces (`<port>.<id>`) for Router-on-a-Stick inter-VLAN routing | `tests/m3-vlan-traceroute.test.ts`, `L06`, `L07` | **Tested** |
| `NET-M3-STP` | IEEE 802.1Q / 802.1D single-tree subset (`M3-M5-PROTOCOLS.md`) | Real BPDU exchange (`01:80:c2:00:00:00`), deterministic Root Bridge election (`priority`, lowest MAC tie-break), `root`/`designated`/`alternate` (`BLK`) roles, link-failure convergence, L2 loops permitted only when STP enabled on all component switches | `tests/m3-stp.test.ts`, `L09` | **Tested** |
| `NET-M4-DYN` | RFC 2453, RFC 2328, RFC 3022/4787, RFC 8200/4861/4443 | RIP v2, single-area OSPF, ACL/NAT/PAT, IPv6/NDP/ICMPv6 | — | **Planned (M4)** |
| `NET-M5-WL` | IEEE 802.11 | Logical wireless AP association and security subsets (non-RF) | — | **Planned (M5)** |
