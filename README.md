# KONEK — Offline Mobile Network Simulator

**Build. Connect. Simulate. Learn.**

KONEK is an offline-first educational network simulator built for Android smartphones (Capacitor + React + TypeScript + React Flow) with an original Minimal Whiteboard UI, deterministic discrete-event simulation engine, simulated host/IOS-style CLIs, interactive animated packet tracing, and a structured 6-module networking course.

---

## Core Capabilities

- **Three Unified Modes (`Sandbox`, `Learning`, `Troubleshooting`)**: Shared topology engine, CLI, GUI inspector, `✉ Send` tap-to-send moving envelope animation (`wired` & `Wi-Fi`), hop-sync packet trace, and offline storage (`IndexedDB` + native `.json` file/share import & export).
- **20 Guided Labs across 6 Modules (`L01`–`L20`)**:
  - **Module 1–2**: Ethernet switching, ARP, IPv4 subnetting, default gateways, static routing, and broken link troubleshooting (`L01`–`L05`).
  - **Module 3**: 802.1Q VLAN access & trunking, Router-on-a-Stick, multi-hop traceroute, STP BPDU root election, DHCP, DNS, and HTTP (`L06`–`L11`).
  - **Module 4**: Wireless Access Point (`ApDevice`) + Host `wlan0` association, RIPv2, and Single-Area OSPF Area 0 with Dijkstra SPF failover (`L12`–`L14`).
  - **Module 5**: Stateful Firewall ACLs, Overload NAT/PAT masquerading, and Dual-Stack IPv6 / NDP / ICMPv6 routing (`L15`–`L17`).
  - **Module 6**: Switch Port Security (`restrict` / `shutdown` + recovery) and multi-layer OSPF/ACL & Edge NAT/IPv6 troubleshooting (`L18`–`L20`).
- **Interactive Teacher Lab Builder (`konek-lab` v1)**: Customize objectives, hints, and typed grading checks inside a visual builder, then save offline or share/export `.json` files.
- **Accessibility & Touch UX**: 44–48px touch targets, button confirmation flashes (`✓ Applied`), keyboard & toolbar `Undo`/`Redo`, non-drag accessible device list, and `prefers-reduced-motion` support.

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

```powershell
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

GitHub Actions CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) also automatically runs `typecheck`, `vitest`, `test:fixtures`, `vite build`, and Android APK builds on every push and PR.

---

## License & Attribution

KONEK is MIT-licensed ([LICENSE](LICENSE)).  
Simulation engine core adapted from [NetSim](https://github.com/michael-borck/netsim) (MIT License, Copyright (c) 2026 Michael Borck) — see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
