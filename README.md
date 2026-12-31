# KONEK — Offline Mobile Network Simulator

**Build. Connect. Simulate. Learn.**

KONEK is an offline-first educational network simulator built for Android smartphones (Capacitor + React + TypeScript + React Flow) with an original Minimal Whiteboard UI, deterministic discrete-event simulation engine, simulated host/IOS-style CLIs, interactive animated packet tracing, and a structured 9-module Cisco-inspired networking course.

---

## Explorer in KONEK

[Download KONEK 1.4.0 for Android](https://github.com/IbemCabahug/konek/releases/download/v1.4.0/KONEK.apk) · [Release notes and checksum](https://github.com/IbemCabahug/konek/releases/tag/v1.4.0)

The integrated app includes 50 Explorer missions and the 28-lab course. It requires Android 7.0 or later. To update the GitHub version of KONEK 1.3.1, install the APK over your existing app. Keep your installation and saved work if Android declines the update.

Choose **New to networks? Explore** on Home. Use **Guest practice** on a shared phone or **On this device** to remember your progress. Start with a prediction, try the experiment, and explain the result. You can make a guess without losing points.

| World | Missions | Activities |
| --- | --- | --- |
| My first network | D01–D05 | Send a ping, choose a recipient, fix a cable, wire a switch and connect two rooms. |
| Discover the internet | D06–D10 | Compare a nearby trip with a simulated outside page, join Wi-Fi, request an address, follow a packet and restore a school site. |
| Address detective | D11–D15 | Try network settings, borrow an address through DHCP, choose a gateway, group addresses and connect a computer lab. |
| The traveling message | D16–D20 | Read ARP and MAC evidence, inspect a frame, follow a route and repair a broken trip while checking the working one. |
| Network Hospital | D21–D25 | Compare working and failed trips to repair cables, addresses, automatic leases and name lookups. |
| The Smart School | D26–D30 | Group club desks, connect two floors and check which groups can reach each other. |
| Connecting Communities | D31–D35 | Set directions between schools, trace the reply and prove that a detour works. |
| Network Guardians | D36–D40 | Check visitor rules, share an outside address and reserve a switch socket. |
| The Digital City | D41–D45 | Compare IPv4 and IPv6, find a neighbor and test a standby link. |
| Master Network Builder | D46–D50 | Plan the rooms, connect a branch, build a school and show which trips worked before, during and after a fault. |

**Try it on your own** gives you a different case in the same mission. **Next** opens the next guided mission. At D50, review your test record and choose **Back to the mission map**. **Practice in** opens the related lab in the regular course, which can save progress. The guest session ends when you open a lab or go Home. The 28-lab course keeps its own rank.

After an independent solution, reviews are due on days 1, 3, 7 and 30. A later review covers missed earlier dates. The Retained milestone requires independent work at least seven days after the first independent solution. These are app milestones, not a claim about learning outcomes.

### Move progress from the separate Android preview

The original [five-mission preview](https://github.com/IbemCabahug/konek/releases/tag/v1.4.0-preview.1) uses separate Android storage and has no progress export. Installing KONEK 1.4.0 leaves that app in place. A separately signed Explorer build with the transfer feature is needed to export those milestones.

If your Explorer build supports transfer, open **New to networks? Explore → On this device → Move saved progress → Copy my progress**. In integrated KONEK, open the same section, paste the code and choose **Import missing missions**. The import skips existing attempts. It does not move projects or course records. Copying the code manually also works if the system clipboard action is unavailable.

Keep both installations and their data until you have checked your records. Anyone with access to this device or code can see these milestones. Guest sessions have no transfer option.

### Building a pilot APK

Use the development prerequisites below. In PowerShell, set the flags before building the web assets. The second flag adds **Facilitator forms** only under Guest practice. Omit it for a learner-only build.

```powershell
$env:VITE_EXPLORER = '1'
$env:VITE_EXPLORER_PILOT = '1'
npm.cmd run build
npx.cmd cap sync android
Push-Location android
try { .\gradlew.bat assembleDebug } finally { Pop-Location }
```

The test package is `android/app/build/outputs/apk/debug/app-debug.apk`. Explorer is on by default. Set `VITE_EXPLORER_PILOT=0` to omit facilitator forms or also set `VITE_EXPLORER=0` to hide Explorer. Repeat the build, sync and assembly steps after flag changes. Changing the flags leaves stored progress intact. Use a compatible signing key for in-place upgrades. Uninstalling or clearing app data can remove offline projects.

See the [facilitator sheet](docs/KONEK-EXPLORER-PILOT.md) and [verification report](docs/TEST_REPORT.md). The pilot has not been evaluated with children yet.

### Building the standalone Explorer preview

Set `VITE_EXPLORER=1` and `VITE_EXPLORER_PILOT=0`, then run the web build and Capacitor sync above. In `android/`, run `.\gradlew.bat -PexplorerPreview=true assembleRelease`. The Gradle property selects `io.konek.app.explorer` and its launcher label. It does not enable JavaScript features. Sign the unsigned APK with the dedicated Explorer key using Android SDK `apksigner` and verify it before distributing. The regular KONEK signing configuration is skipped for this variant. For integrated KONEK, omit the Gradle property and leave facilitator forms off.

## Core Capabilities

- **Three Unified Modes (`Sandbox`, `Learning`, `Troubleshooting`)**: Shared topology engine, CLI (`hostname`, `show cdp neighbors`, `write memory`, `reload`), GUI inspector, `Ping` tap-to-send moving envelope animation (`wired` & `Wi-Fi`), stacked OSI/TCP-IP PDU inspector, floating canvas speed/pause/`Ports` controls, Layer 3 Switch (`l3switch` with SVIs & `ip routing`), and offline storage (`IndexedDB` + native `.json` file/share import & export).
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
