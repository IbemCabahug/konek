# KONEK — Offline Mobile Network Simulator

**Build. Connect. Simulate. Learn.**

KONEK is an offline-first educational network simulator built for Android smartphones (Capacitor + React + TypeScript + React Flow) with an original Minimal Whiteboard UI, deterministic discrete-event simulation engine, simulated host/IOS-style CLIs, interactive animated packet tracing, and a structured 9-module Cisco-inspired networking course.

---

## Core Capabilities

- **Three Unified Modes (`Sandbox`, `Learning`, `Troubleshooting`)**: Shared topology engine, CLI (`hostname`, `show cdp neighbors`, `write memory`, `reload`), GUI inspector, `✉ Send` tap-to-send moving envelope animation (`wired` & `Wi-Fi`), stacked OSI/TCP-IP PDU inspector, floating canvas speed/pause/`Ports` controls, Layer 3 Switch (`l3switch` with SVIs & `ip routing`), and offline storage (`IndexedDB` + native `.json` file/share import & export).
- **Random Outage Challenge, Offline Subnet Drill, Career Guide & Mastery Ranks**: Practice six outage scenarios, selected at random (plus repeatable seeded troubleshooting tickets), saved Random Outage & Teacher Lab exercise recovery, IPv4 CIDR calculator & multiple-choice subnet drill, entry-level Career Guide (Job Roadmap, Error Decoder, Top 10 Interview Q&A), plain-English analogies + numbered walkthroughs across all 28 lessons, dynamic next-unfinished course prompt, module mastery badges, and subtle mobile haptics.
- **28 Labs across 9 Modules (`B01`–`B04`, `L01`–`L24`)**:
  - **Module 0 (Start Here — Beginner Path)**: First cable & ping, OSI/TCP-IP layers, `/26` IPv4 subnetting, and Cisco IOS CLI mode hierarchy (`B01`–`B04`) with analogies & step-by-step guides.
  - **Module 1**: Ethernet switching, ARP, IPv4 subnets, default gateways, static routing, and Layer 1/2 troubleshooting (`L01`–`L05`).
  - **Module 2**: 802.1Q VLAN access & trunking, Router-on-a-Stick, STP BPDU root election, and Layer 3 Switch Inter-VLAN SVIs (`L06`, `L07`, `L09`, `L24`).
  - **Module 3**: Multi-hop traceroute, DHCP, DNS, and HTTP checks (`L08`, `L10`, `L11`).
  - **Module 4**: Wireless Access Point (`ApDevice`) + Host `wlan0` association, RIPv2, and Single-Area OSPF Area 0 with Dijkstra SPF failover (`L12`–`L14`).
  - **Module 5**: Stateful Firewall ACLs, Overload NAT/PAT masquerading, and Dual-Stack IPv6 / NDP / ICMPv6 routing (`L15`–`L17`).
  - **Module 6**: Switch Port Security (`restrict` / `shutdown` + recovery) and multi-layer OSPF/ACL & Edge NAT/IPv6 troubleshooting (`L18`–`L20`).
  - **Module 7 (Capstone)**: Small Office Hybrid LAN (Wi-Fi + wired + DNS/HTTP) and Branch Office Full-Stack Troubleshooting (`L21`–`L22`).
  - **Module 8 (Follow the Packet)**: Diagnose one broken path using two working controls, optional hints, and three reachability checks (`L23`).
- **Interactive Teacher Lab Builder (`konek-lab` v1)**: Customize objectives, hints, and typed grading checks inside a visual builder, then save offline or share/export `.json` files.
- **Accessibility & Touch UX**: 44–48px touch targets, button confirmation flashes (`✓ Applied`), unified 7-device Add modal with focus restoration, smart compatible port-pair validation, inline inspector guidance & `<details>` examples, stale lab check warning (`Network changed. Check lab again.`), keyboard-accessible trace disclosure rows & filter empty states, keyboard & toolbar `Undo`/`Redo`, non-drag accessible device list, and `prefers-reduced-motion` support.

---

## Learning & Practice

- **28 guided labs across 9 modules** — Start by observing the network. Open **Lesson notes** for a walkthrough, explanations and commands to try.
- **Knowledge checks** — After a lab passes, answer a short question for feedback. Network checks determine completion. You can retry the question in **Review lesson**.
- **Troubleshooting and Random Outage** — Compare working and broken connections before changing a setting. **Show a hint** and **Next hint** offer clues. **Show solution** reveals a repair and the exact setup checks.
- **Seeded Tickets** — Practice finding a missing cable, an incorrect address prefix or a wrong gateway. Use the same seed on the same version to repeat a ticket. Older saved tickets keep their original fault when reopened or reset.

---

## Known Educational Scope & Abstractions

- Virtual clock simulation only (no real OS sockets, root access, VPN, or physical RF attenuation).
- Supported CLI commands represent documented educational subsets of Windows-like host commands and Cisco IOS-style syntax (`?` / `help` lists supported commands in each mode).
- `curl` supports simulated `http://host[:port][/path]` requests (`HTTPS` is explicitly rejected).
- Optional advanced enterprise protocols (BGP, EIGRP, IPsec VPN, QoS, multiuser) are outside v1.0 scope.

---

## Development & Verification

```powershell
# TypeScript check
npm.cmd run typecheck

# Unit & integration test suite
npm.cmd test

# Golden fixture validation (29 checks)
npm.cmd run test:fixtures

# Web production bundle
npm.cmd run build
```

### Android APK Build

Build from a fresh Windows checkout using **Node 24**, **JDK 21**, and **Android SDK 36**. Always build the web assets (`dist/`) before running Capacitor sync, and note that `assembleRelease` produces an unsigned variant unless local release signing is configured:

```powershell
npm.cmd ci
npm.cmd run build
npx.cmd cap sync android
Push-Location android
.\gradlew.bat assembleDebug assembleRelease
Pop-Location
```

To produce a signed release APK, generate a local release keystore and create an untracked `android/keystore.properties` file before running `assembleRelease` (never commit keystores or `keystore.properties`):

```powershell
keytool -genkey -v -keystore android/konek-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias konek
# Then create android/keystore.properties with storeFile, storePassword, keyAlias, keyPassword
```

GitHub Actions CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs on pushes to `main` and pull requests targeting `main` (`typecheck`, `vitest`, `test:fixtures`, `vite build`, and Android APK builds).

---

## License & Attribution

KONEK is MIT-licensed ([LICENSE](LICENSE)).  
Simulation engine core adapted from [NetSim](https://github.com/michael-borck/netsim) (MIT License, Copyright (c) 2026 Michael Borck) — see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
