# Research delta and provisional engine recommendation

Date: 2026-11-30. Use alongside MASTER_PLAN.md sections 2–3. Evidence levels: D = public document inspected; C = actual code inspected; T = test executed. No C or T for the simulation implementation in this package.

## Candidate 1: Michael Borck NetSim

Public sources inspected: [repository/README](https://github.com/michael-borck/netsim), [design](https://github.com/michael-borck/netsim/blob/main/docs/DESIGN.md), [user guide](https://github.com/michael-borck/netsim/blob/main/docs/USER_GUIDE.md), [raw license](https://raw.githubusercontent.com/michael-borck/netsim/main/LICENSE), [package manifest](https://github.com/michael-borck/netsim/blob/main/package.json). Mutable main branch; pin SHA before reuse.

- D: MIT license at upstream main names Michael Borck, 2026; preserve copyright and permission notice in substantial copies, and examine asset/dependency terms. This is not a completed license audit.
- D: README identifies `src/engine/` and `src/commands/` as UI-independent; the design describes event-driven simulation. This separation is the most valuable reuse opportunity. Exact APIs and file layout must be read from checkout.
- D: manifest version 0.1.0; React ^18.3.1, @xyflow/react ^12.3.0, @xterm/xterm ^5.5.0 and @xterm/addon-fit ^0.10.0 shown; README also identifies Zustand, Vite and Vitest. Use lockfile versions rather than these ranges when auditing. No dependency versions selected for KONEK yet.
- D: scripts `npm test`, `npm run build`, `npm run dev` exist; README notes bin-links=false in .npmrc. Prefer npm ci with lockfile after inspecting lifecycle scripts and dependencies.
- D: upstream persistence is localStorage with JSON export. Do not assume IndexedDB has already been implemented. Choose one persistence path for KONEK; retain portable export.
- D: advanced features and lab grading are described by author, not reproduced. Never mark them complete without KONEK-specific tests.

| Feature family | Upstream documentation | KONEK work |
|---|---|---|
| Ethernet/L2, ARP, IPv4, ICMP, static routes | Claimed | Test positive/negative paths, TTL, caches, route selection |
| Linux-style CLI | Claimed | Keep only as labeled optional dialect; implement small IOS-style adapter using same model |
| DNS/DHCP/HTTP, TCP/UDP, RIP, NAT/firewall | Claimed | Reuse only after respective milestone tests |
| Access VLAN, wireless association | Claimed | Check broadcast isolation; retain milestone order |
| OSPF, 802.1Q trunks, IPv6 | Listed as future work | Preserve roadmap, implement later |
| Lab grading | Claimed | Evaluate typed checks; add KONEK troubleshooting fixtures |
| Android APK, touch UI | Not demonstrated | Capacitor spike + physical testing |

## Candidate decision
Prefer candidate engine if license, deterministic trace, actual tests and separability pass. Do not port all upstream features or UI blindly. Start by reusing the smallest tested engine/command slice; if it has pervasive coupling or poor fidelity, write a narrow TypeScript engine instead. Flutter fallback only if device evidence rules out web approach; no simultaneous stacks. [Rust/WASM alternative](https://github.com/netsim-labs/netsim) is AGPL according to public project info; no reuse without explicit license decision. Avoid GNS3/VM/firmware architecture.

## Evidence limits
Git clone / ls-remote could not resolve github.com in this execution environment. Public directory fetch also failed. License was read via raw public URL, not pinned checkout. No source code was downloaded, no test passed or failed, no APK built and no phone benchmark measured. Physical testing and local dependency audit remain mandatory. No market exclusivity claim.
