# Independent validation scenarios (expected results, NOT executed)

Use a fresh simulator per case except stated warm-cache steps. These are abstract fixtures, not a claimed upstream JSON schema. Implement test adapter after inspecting actual engine. All addresses private, virtual traffic only. Exact simulated time and initial cache policy are implementation-defined; assert causality, not a made-up RTT. Use valid distinct MACs per NIC and enabled ports by default. All pings require both request and reply. For errors, distinguish local validation, ICMP errors and timeout.

## Base topologies
A: H1 192.168.10.10/24 — S1 — H2 192.168.10.20/24. No gateways. Each has unique MAC; switch ports separate.
B: H1 192.168.10.10/24 gateway .10.1 — S1 — R1 LAN1 192.168.10.1/24; R1 LAN2 192.168.20.1/24 — S2 — H2 192.168.20.20/24 gateway 192.168.20.1. Gateway .10.1 means 192.168.10.1. No additional static routes required for directly connected LANs.
C: H1/S1/R1 LAN from B; R1 transit 10.0.0.1/30 — R2 transit 10.0.0.2/30; R2 LAN 192.168.20.1/24 — S2/H2. R1 static 192.168.20.0/24 via 10.0.0.2; R2 static 192.168.10.0/24 via 10.0.0.1. H1/H2 gateways as B.

| ID | Setup/action | Expected outcome / assertions |
|---|---|---|
| S01 | A cold caches, H1 pings H2 | ARP request broadcast reaches H2, reply returns; switch learns source MACs; ICMP request and reply; success, trace correlation |
| S02 | A after S01, ping again before expiry | Success; valid cache avoids redundant resolution; expire cache then resolve again if modeled |
| S03 | A change H2 to 192.168.20.20/24, H1 pings new address | H1 has no route/gateway; no false success and no ordinary ARP for off-link destination |
| S04 | A disconnect H2 cable; ping H2 | Fails, no reply; trace reflects missing operational link or ARP timeout. Reconnect then new probe succeeds |
| S05 | B, cold caches, H1 ping H2 | Host ARPs for gateway, R1 routes and resolves H2, reply returns. L2 MACs change across router; L3 addresses retained; TTL reduced once per routed direction |
| S06 | C, remove R2 return route only, ping H2 from H1 | Request may reach H2, reply cannot route back; no echo success. Restore R2 route, ping passes |
| S07 | A add H3 192.168.10.30/24 to S1 | Unknown unicast/broadcast floods eligible ports except ingress; learned H1-to-H2 unicast not forwarded to H3; H3 ignores unrelated frames |
| S08 | B administratively shut R1 LAN2 | No successful H1-H2 ping; connected route invalid/withdrawn according to model. no shutdown restores reachability |
| S09 | Router routing table unit fixture with /16 and more-specific /24 via distinct usable next hops | Destination in /24 chooses /24; another destination only in /16 chooses /16; default route only when no more-specific match |
| S10 | B send modeled ICMP echo with TTL=1 from H1 | R1 does not forward to H2; time-exceeded generated if model supports and return path valid; no echo success |
| S11 | Reject IPv4 256.1.1.1 and mask 255.0.255.0; command in wrong mode | Clear error and pre/post config equivalent; no phantom route |
| S12 | Try adding an L2 cycle through two switches before STP | Explicit unsupported loop or bounded simulation stop; no infinite events and no invented Ethernet TTL |
| S13 | Replay A cold with same virtual clock inputs, pause/step | Same ordered trace excluding intentional UI IDs; pause freezes virtual time; step advances documented event granularity |
| S14 | Save B, reload, run ping; try malformed JSON | Config/positions preserved, ping works; malformed import rejected without replacing good project; dynamic cache reset/persistence documented |

## Five MVP lab definitions
| Lab | Mode | Starting state and objective | Grade (actual state and probe) |
|---|---|---|---|
| L01 | Learning | A with unconfigured PC IPs; connect and address both | Correct IP/prefix, link, successful ping, ARP trace |
| L02 | Troubleshooting | A with H2 192.168.20.20/24; repair address | H2 in correct subnet, H1↔H2 pings, explanation of mismatch |
| L03 | Learning | B with router interfaces and gateways unset; configure | Active correct addresses, gateways and bidirectional ping |
| L04 | Learning | C with static routes absent; configure both | Both routes and round-trip probe; explain return path |
| L05 | Troubleshooting | B with R1 LAN2 shutdown | Restore admin/operational state, ping succeeds and explain cause |

Each fixture resets to baseline; no string matching for grading. Wrong subnet scenarios specifically use an absent gateway, not a claim that every subnet mismatch always fails. Missing return route may yield timeout rather than a delivered error. No test passes simply because a route exists or an animation plays. Record output and source paths for each actual run; mark unsupported capabilities separately.
