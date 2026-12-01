# KONEK — M0 Architecture Decisions

**Date:** 2026-12-01  
**Gate:** M0 (pending owner approval before M1)

---

## ADR-001: Simulation Engine & Upstream Reuse
- **Decision:** Adopt `michael-borck/netsim` at pinned commit `c3075e7fe65b7e17515d802eaef625bab751af58` (MIT License, `Copyright (c) 2026 Michael Borck`) as KONEK's single TypeScript simulation core (`src/engine/`), rather than building a second engine from scratch or adopting the AGPL Rust/WASM candidate.
- **Evidence:** All 72 upstream tests pass, `src/engine/`, `src/commands/`, and `src/labs/` have zero DOM/timer/shell/network coupling, and 11/14 KONEK scenarios pass natively (`S01`, `S03–S10`, `S13`, `S14`) with 3 well-scoped gaps (`S02`, `S11`, `S12`).
- **Required M1 extensions on the shared engine:**
  1. Add **ARP cache & switch MAC table aging** over virtual time (`S02`).
  2. Add an **explicit L2 loop guard** (reject L2 switch cycles or enforce a clearly labeled simulation event bound until M3 STP) (`S12`).
  3. Add a **structured causal event/trace stream** alongside `WireTransfer` so packet drops, ARP resolutions, and route lookups explain *why* a packet succeeded or failed.
  4. Add an **IOS-style CLI parser & mode state machine** (`User >`, `Privileged #`, `(config)#`, `(config-if)#`, dotted-decimal masks) plus Windows-like host commands (`ipconfig`, `ping`, `arp -a`) operating on the exact same `IpDevice` state (`S11`). Keep NetSim's Linux `iproute2` dialect only if explicitly labeled or omitted per device model.
- **License obligation:** Preserve Michael Borck's MIT copyright and permission notice in `THIRD_PARTY_NOTICES.md` and in the bundled Android app notices.

## ADR-002: UI Stack, Renderer & Mobile Layout
- **Decision:** Proceed with **Option A** — **TypeScript (strict) + React 18 + Vite + `@xyflow/react` (`12.11.2`)** in the approved Minimal Whiteboard style (`#FFFFFF` canvas, `#F1F5F9` surface, `#2563EB` accent, `#0F766E` up, `#B91C1C` down + explicit labels/icons). Do not pursue Flutter (Option B) because Option A passed all M0 device gates cleanly.
- **Tap-first topology interaction:** Keep tap-to-connect port/device wiring (no small-handle drag precision required on phones).
- **Landscape refinement (from Vivo V29e 5G feedback):** In landscape orientation, collapse or merge the header and editing toolbar into a single compact top bar (or slim side rail) so the whiteboard canvas retains maximum vertical space for panning and hovering.

## ADR-003: Mobile Terminal Component
- **Decision:** Build a lightweight **native-input, desktop-styled terminal component** instead of adopting `@xterm/xterm`.
- **Rationale:** The native input passed Android 15 IME/soft-keyboard testing with zero issues and kept the JS bundle small (`413.68 kB` vs NetSim's `775.07 kB` with xterm). For M2, style it like a real desktop terminal: unified monospace viewport with inline prompt (`R1#`, `H1:~$`), command history (Up/Down), full-screen toggle, and quick-action bar (`Tab`, `?`, `Ctrl+C`, common flags).

## ADR-004: Persistence & Schema
- **Decision:** Use **IndexedDB** for local project/lab progress storage paired with **versioned portable JSON export/import** validated atomically before mutating live state. No backend, cloud sync, or native SQLite required.

## ADR-005: Android Packaging & Build Toolchain
- **Decision:** Package offline Android APKs with **Capacitor 8 (`8.6.3`)** bundling local Vite `dist/` assets (`minSdkVersion = 24`, `compileSdkVersion = 36`, `targetSdkVersion = 36`, no `server.url`), built with **OpenJDK 21** and local Android SDK.
- **Evidence:** Unsigned release APK is `3.15 MB` (target `<= 50 MB`), cold launch median on Vivo V29e 5G is `1.33 s` (target `<= 3 s`), and app PSS is `132.1 MB` (target `<= 150 MB`).

---

## Gate M0 Approval & M1 Decisions (2026-12-01)

- **Owner approval recorded:** Option A (`TypeScript + React 18 + Vite + @xyflow/react + Capacitor 8`) approved; scratch directory `C:\antigravity-proj\konek-scratch\` retained through M2.
- **ADR-006 Project License:** Adopted **MIT License** in `LICENSE` (`Copyright (c) 2026 KONEK Contributors`), compatible with NetSim's MIT core, with full upstream attribution preserved in `THIRD_PARTY_NOTICES.md`.
- **ADR-007 M1 Port Naming & Guardrails:** Standardized device interface names to match KONEK's validation fixtures (`eth0` on PCs/servers, `g0/0`–`g0/3` on routers/firewalls, `p1`–`p8` on switches/APs), added `60s` ARP aging, `300s` switch MAC aging, L2 switch cycle rejection until M3 STP, and a `500`-entry causal `TraceEvent` log.

---

## Gate M2 Decisions (2026-12-01)

- **ADR-008 Android 15 Immersive Fullscreen & Safe Insets:** Configured Capacitor 8 `SystemBars` (`hidden: true`, `style: 'LIGHT'`) paired with `MainActivity` sticky immersive mode (`BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE`, `LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES`), `android:windowSoftInputMode="adjustResize"`, and CSS safe-area padding (`max(env(safe-area-inset-*), var(--safe-area-inset-*))`). Kept Capacitor's own `SystemBars` `OnApplyWindowInsetsListener` intact so Android 15 IME and display cutout insets remain accurate without third-party status bar plugins.
- **ADR-009 Shared Panel Fullscreen Navigation:** Placed the `Exit full` button in the shared `.sheet-tabs` bar whenever fullscreen mode is active (and omitted duplicate `Exit full` inside the terminal topbar), so users can leave fullscreen directly from `Lab`, `Configure`, `Terminal`, or `Packets` without switching tabs.

