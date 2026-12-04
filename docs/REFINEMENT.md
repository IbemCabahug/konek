# KONEK 1.3.0 refinement audit

This update builds on revision `a4a0417` (1.2.1). The simulator, curriculum, React whiteboard, Capacitor Android app, and IndexedDB stores remain in use. The current catalog has 9 modules, 28 built-in labs, 118 checks, and 6 randomized outages. The starting revision had 117 checks. Built-in lab IDs, finished-lab records, and project schema v1 remain compatible.

## Findings and changes

| Priority | Effort | Learning impact | Confirmed finding and correction |
|---|---|---|---|
| P0 | Medium | High | OSPF Hello and modeled LSA traffic rode UDP port 89 over Ethernet broadcast. OSPF now uses IPv4 protocol 89, TTL 1, and AllSPFRouters multicast `224.0.0.5` / `01:00:5e:00:00:05`. RIPv2 uses its own UDP 520 multicast group. |
| P0 | Medium | High | IPv6 Neighbor Solicitation used the target's unicast IPv6 address and Ethernet broadcast. Ordinary address resolution now uses ICMPv6 type 135, its solicited-node multicast group and `33:33` Ethernet mapping. The owning interface returns a type 136 unicast advertisement. Both use Hop Limit 255. |
| P0 | Low | High | JavaScript number coercion accepted missing, hexadecimal and noncanonical IPv6 prefix lengths. IPv4 and IPv6 now share decimal-prefix parsing. IPv6 mixed notation parses, and configuring a port separately checks address suitability. |
| P0 | Medium | High | Static addresses passed L10 and L12, a broken alternate OSPF path passed L14, and a secured port outside the traffic path passed L18. DHCP checks require a client binding and matching server lease. L14 cuts the active exit in a copy, then verifies a new OSPF exit and two-way traffic. L18 sends authorized traffic and verifies real violation enforcement in a copy, including both restrict and shutdown. |
| P0 | Medium | High | Home navigation could discard edits. Saves now debounce, flush on leaving the workspace, and report storage failures. Undo/redo restores configuration and allows dynamic state to rebuild. Saved DHCP clients reacquire a lease. A manually configured address survives Release DHCP. |
| P0 | Medium | High | Port-security shutdown changed the administrative setting. Error-disable now affects link operation separately and gets its own label and recovery action. |
| P1 | Medium | High | Connected ends could not be disconnected from the port picker, and some unavailable ports were hidden. Free pairs show Connect, matching pairs show Disconnect, and occupied or incompatible pairs explain the reason. Duplicate link IDs, physical-to-virtual cable attempts and invalid Wi-Fi pairs are rejected before mutation. STP-enabled redundant links remain possible. |
| P1 | Medium | High | RIP/OSPF commands skipped router configuration mode, numeric input was too permissive, and static-route removal could ignore the supplied next hop. IOS-style modes, supported syntax, interface aliases, contextual help and accurate state display now use the same configuration as the GUI. |
| P1 | Medium | High | Probe diagnosis lost relevant drops at the trace cap and could report unrelated events as confirmed failures. Correlated, newer events support confirmed attribution. Other outcomes give grounded inspection steps and identify the probe as ICMP or ICMPv6. |
| P1 | Medium | High | Introductory explanations conflated broadcasts, translation, routing, DHCP request/acknowledgment, DNS transport, and other concepts. Revised lessons teach the plain-language behavior, then the technical term and a usable example. Beginner labs include a prediction or observation, setup, verification, hints and a self-explanation checkpoint. DNS labs teach `.test` and the checks retain a fallback for old `.local` projects. |
| P1 | Medium | High | Packet details labeled all decisions as OSI Layer 4+ and assumed Ethernet when the medium was absent. The log now shows only recorded fields and distinguishes packet details from routing or cache decisions. Pause, Resume, and Step coordinate with wire playback. |
| P2 | Medium | Medium | Workspace selection could reset fit and refocus the initial device. Selection, panning, and zoom now have separate roles. Important editing controls have text labels, links expose their state, and smaller touch targets were enlarged where layout permits. Home dialogs support keyboard focus containment and return. |

## Application coverage

| Area | Reviewed paths and controls |
|---|---|
| Home and curriculum | New sandbox, example topologies, saved projects and deletion, import/export, missing-exercise recovery, track filters, all course modules, guided and independent labs, six outage variants, lab builder, subnet drill, career guide and progress. |
| Whiteboard and configuration | PC, server, Ethernet switch, Layer 3 switch, router, firewall and access point. Device placement, rename/delete, pan/zoom/fit, port and link selection, Ethernet and Wi-Fi links, connection status, addressing, gateways, routes, DNS/DHCP/HTTP, VLAN/trunks/SVIs, spanning tree, port security, wireless settings, ACL and NAT controls. |
| Console and simulation | Host commands, IOS-style modes, inspector synchronization, ping, traceroute, DNS/HTTP, wire animation, trace fields and filtering, history, playback speed and scheduler controls. |
| Storage | Project v1 parsing and import, custom lab import, saved outage snapshots, progress transactions, debounced edits, undo/redo snapshots, and DHCP reacquisition. |

## References

- Encapsulation and multicast groups. [RFC 2328 Appendix A.1](https://www.rfc-editor.org/rfc/rfc2328#appendix-A.1), [RFC 2453 §4](https://www.rfc-editor.org/rfc/rfc2453#section-4), [RFC 4861 §§4.3–4.4 and 7](https://www.rfc-editor.org/rfc/rfc4861#section-7), [RFC 4291 §§2.2 and 2.7.1](https://www.rfc-editor.org/rfc/rfc4291#section-2.7.1), [RFC 2464 §7](https://www.rfc-editor.org/rfc/rfc2464#section-7), [RFC 8200](https://www.rfc-editor.org/rfc/rfc8200).
- Teaching and service behavior. [ARP RFC 826](https://www.rfc-editor.org/rfc/rfc826), [DHCP RFC 2131](https://www.rfc-editor.org/rfc/rfc2131), [DNS RFC 1035](https://www.rfc-editor.org/rfc/rfc1035), [DNS over TCP RFC 7766](https://www.rfc-editor.org/rfc/rfc7766), [reserved DNS names RFC 2606](https://www.rfc-editor.org/rfc/rfc2606), [Multicast DNS RFC 6762](https://www.rfc-editor.org/rfc/rfc6762), [IPv4 examples RFC 5737](https://www.rfc-editor.org/rfc/rfc5737), [IPv6 examples RFC 3849](https://www.rfc-editor.org/rfc/rfc3849).
- Vendor and platform behavior. [Cisco RIP](https://www.cisco.com/c/en/us/td/docs/routers/ios-xe/ip-routing/b-ip-routing/m_irr-cfg-info-prot-0.html), [Cisco OSPF](https://www.cisco.com/c/en/us/td/docs/routers/ios-xe/ip-routing/b-ip-routing/m_iro-cfg-0.html), [Cisco switches and trunks](https://www.cisco.com/c/en/us/td/docs/switches/lan/c9000/lyr2-fwd/vlan/vlan-configuration-guide/configure-vlan-trunks.html), [Cisco err-disable recovery](https://www.cisco.com/c/en/us/support/docs/lan-switching/spanning-tree-protocol/69980-errdisable-recovery.html), [IEEE 802.1Q](https://standards.ieee.org/ieee/802.1Q/10323/), [Android accessibility](https://developer.android.com/guide/topics/ui/accessibility/apps).

## Model boundaries and deferred work

- OSPF is a single-area, point-to-point-style educational model. Neighbor state, LSA flooding and SPF are simplified. DR/BDR elections, database exchange and acknowledgments, area borders, authentication and platform-specific timers require a larger state machine. RIP and OSPF use configured IPv4 ports globally in KONEK. IOS interface-selection syntax, multiple routing processes, PVST, rapid-PVST, MST, and fully numbered or named ACL/NAT policies are outside the supported dialect.
- IPv6 Neighbor Discovery covers ordinary NS/NA lookup. Router Advertisements, duplicate address detection, Neighbor Unreachability Detection, checksums, and multicast snooping are deferred. DHCP covers the simulated local address exchange and release. Lease expiry/renewal timers, relay, multi-interface DHCP policy and complete server negotiation remain larger work. DNS covers virtual A queries, and HTTP is a small local TCP service.
- The topology editor supports loops across switches with STP enabled. An edge joining two ports on the same device, a real wireless channel model and physical cable types remain outside the editor. They require additional UI and simulator behavior.
- History and wire queues are bounded. Native accessibility across all controls, extended gesture and UI soak tests, and startup, battery, memory, and animation profiling on low-end phones require a physical-device pass. IndexedDB can preserve completed writes. A process killed during the debounce or disk transaction may lose that pending edit.

## Verification

- Baseline `npm.cmd test -- --reporter=dot` passed 85 tests across 23 files. Targeted pre-change tests demonstrated the original IPv6 syntax, OSPF and ND packet failures, all four assessment bypasses, five CLI syntax/state regressions, and three probe diagnosis problems.
- Independent regressions live in `tests/refinement-regressions.test.ts`, `tests/ios-syntax-refinement.test.ts`, and the existing connectivity, routing, services, security, storage, UI helper, and lab suites. The lab verification exercises both starting and solved configurations for all 28 built-in labs and six outage variants.
- The final `npm.cmd test -- --reporter=dot` run passed 104 tests across 25 files. `npm.cmd run test:fixtures` passed all 29 fixture checks. The production TypeScript and Vite build passed, and `git diff --check` passed.
- The existing 20-device/30-link and 50-device/100-link test took 755 ms in the baseline run and 432 ms in the final run. These are desktop test-run timings under different host load. The production JavaScript bundle is 772.20 kB minified and 229.22 kB gzip. Vite reports its existing large-chunk warning. The scope of this measurement excludes Android rendering, startup and battery use.
- Desktop browser smoke attempts timed out at Chrome DevTools navigation on both the development and production web servers. Automated helper and engine tests cover interaction state and topology, while the deployed touch and screen-reader experience still requires device testing.

## Android verification

- The local emulator was configured with the Android 15 (API 35) AOSP test image. It hung in the QEMU CPU thread before becoming usable in both the WHPX hardware-accelerated run and the software-only run. ADB listed no physical device. APK interaction, native accessibility, and device performance were therefore unverified in this environment.
- The original 1.2.1 debug APK measured 4,326,966 bytes. Packaging follows the project sequence of production build, Capacitor sync, and Gradle 8.14.3 using JDK 21. The app keeps package ID `io.konek.app`, minimum SDK 24 and target SDK 36. Version 1.3.0 uses Android version code 5.
- The final offline Gradle build completed both variants in 2 minutes 59 seconds. `aapt` verified the package ID, version and SDK levels in both APKs. The three bundled web files match the final Vite output byte for byte. `apksigner verify` verified the debug APK's v2 signature.

| Artifact | Size | SHA-256 |
|---|---:|---|
| [Installable debug APK](../android/app/build/outputs/apk/debug/app-debug.apk) | 4,342,874 bytes | `1cbb541716b5f78694c64d8c8139e734d4834a4dc926f472a20756bb122d931c` |
| [Unsigned release APK](../android/app/build/outputs/apk/release/app-release-unsigned.apk) | 3,333,513 bytes | `803f7dbaf8f7a6dc21830bf3fbab02f09e7e4d4e7e1fe79eddd366a16079f213` |
