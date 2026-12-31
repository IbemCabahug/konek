# KONEK 1.4.0 · Explorer through D50

Explorer now includes ten worlds in the integrated app. All 50 missions link to the existing 28-lab catalog. The final project records the working school, a cable fault and the repaired network.

| Check | Result |
| --- | --- |
| Automated checks | TypeScript, 715 tests across 50 files, 29 simulator fixtures and production builds passed. Vite reports a large JavaScript chunk. |
| Browser | Chromium completed D20 followed by D21–D50 in guided and independent modes. It checked the D50 repair record, return to the map, L22, focus, narrow layouts and enlarged text. |
| Progress | Tests covered all 50 records, simulated review dates, rejected answers and assisted retries. Browser checks covered duplicate import, assistance after reload and guest isolation. |
| Limits | Physical upgrades, Android progress transfer, TalkBack, rotation, force-stop recovery, airplane mode and supervised learner testing are pending. Automated tests do not measure learning outcomes. |

To repeat the production walkthrough, run `npm run build` and then `node validation/explorer-walk.mjs --preview --all`. Set `KONEK_CHROME` to a local Chrome or Chromium executable if needed. The script starts a loopback server, uses a disposable browser profile and closes both after the run.

## Historical report · KONEK 1.4.0 RC 1

**31 December 2026 · Local verification**

Explorer is available from Home in the standard build. The classroom pilot below is the historical report for the original five missions. The integrated build adds three more worlds and keeps the regular 28-lab course, projects and progress separate.

| Check | Result |
| --- | --- |
| Source | TypeScript and Vite production build passed. Vite still reports the existing large JavaScript chunk warning. 236 tests passed across 38 files. All 29 simulation fixtures passed. |
| Phone-width Chromium | Completed D01–D20 at 320 CSS pixels with touch enabled and motion reduced. Also exercised all five original independent cases. D01, D02, D03, D04 and D05 opened B01, L02, L05, L01 and L03 respectively. |
| Feedback | Repeated disconnected tests changed the guidance. Three D01 tests revealed the visual connection cue. Incorrect explanations and a wrong D02 address were marked and disabled. A wrong recipient prevented credit on the independent attempt. |
| Saved work | A disposable profile with 28 completed labs kept its 28/28 status after a day-one review and more Explorer work. Progress survived reload, imported into a second browser profile and survived duplicate import without overwriting prior attempts. |
| Review timing | Simulated clocks covered days 1, 3, 7 and 30. Day-one and day-three reviews do not award the Retained milestone. |
| Android | Both non-debuggable APKs passed Gradle release assembly, zip alignment, v2 signature checks and byte-for-byte comparison of the packaged HTML, CSS and JavaScript with the final web build. Each app has version code 8. KONEK uses the same Android debug signing certificate as the distributed v1.3.1 package for local upgrade testing. The standalone transfer build uses the separate Explorer preview certificate. |
| Limits | Physical device upgrades, transfer between installed Android apps, TalkBack, rotation, force-stop recovery, airplane mode and supervised student sessions remain unverified. No learning outcomes are inferred from automated tests. |

[Mission map](references/explorer/integrated-map.png) · [Local and outside checks](references/explorer/outside-site.png) · [Completion choices](references/explorer/next-steps.png)

### Local build checksums

| File | SHA-256 |
| --- | --- |
| KONEK-1.4.0-rc.1.apk | F9946C86480766250EDB99CF430964C5829441FFA8D705EB38C2DD1B118ABFB4 |
| KONEK-Explorer-preview.2.apk | ED419AEFA5AC951CCCFAE3C0B0916815C6F3577011D11E174743BBB1B1C85D7B |

## Recheck the original reports

1. In Guest practice, start D01. Choose any prediction and send three tests before connecting. Check the changing guidance and highlighted control. Connect and test again. Pick both incorrect explanations. Each should remain visible and unavailable until Retry.
2. In D02, send to the wrong address. Confirm the result names the recipient, then choose the other address. The first address should be marked as tried. Repeat in independent practice and verify that help or a wrong choice leaves the milestone at Understood.
3. Finish D05. Check that independent practice stays in D05, Next opens D06 and the regular course action opens L03. Return Home and check the original course rank.
4. Use a disposable saved profile for the transfer test. Import an Explorer code in a second profile. Repeat the import and confirm the destination keeps its existing attempts.

---

# KONEK Explorer · Pilot build verification

**30 December 2026 · implementation commit `205514f` · Android debug APK**
The software checks below passed. A physical Android run and the two learner sessions remain open. No learner outcomes are reported here.

| Check | Evidence |
| --- | --- |
| Baseline at `2c7d905` | TypeScript, 127 tests, 29 fixture checks and web build passed. |
| Final source | TypeScript, 163 tests in 34 files and 29 fixture checks passed. Vite built the regular and pilot versions. The existing bundle-size warning remains. |
| Five missions | Browser walkthrough completed D01–D05, an independent cable and router repair, a wrong recipient in D02 and the handoff to B01. All three guest assessment forms accepted both repaired and preserved connections. |
| Input and accessibility | Chromium touch and keyboard simulation, list selection, double-click, focus on the explanation, reduced motion and exit during replay. Checked the router board at 320 and 360 CSS px, 720 × 360 landscape and twice the default text size at 320 px. |
| Progress | Reload preserved milestones. Guest practice cleared on Home. A clue in one tab blocked independent credit in another. Denied storage showed a temporary session. A failed assistance write opened the guided example before revealing the saved challenge. Simulated timestamps tested the seven-day boundary. |
| Compatibility | A disposable copy of the 28/28 walkthrough profile retained rank, saved labs, a custom lab and ticket 42 while switching from regular to Explorer and back. B01 reopened and a v1 project imported in each build. L10 and L12 passed 4/4 after address renewal. Active leases and a waiting client were both observed. |
| Packaging | Capacitor sync and Gradle 8.14.3 offline debug assembly passed. APK Signature Scheme v2 verified with Android build-tools 36.0.0. The bundled HTML, JavaScript and CSS matched the tested pilot build byte for byte. |

**Pilot artifact** — `KONEK-Explorer-Pilot.apk`, 4,634,997 bytes. SHA-256 `14650E4E149B050DC92A3EAE271D87DA7DCC42ABD3F31A88B0D7AA794BE5982F`. Build flags and rollback instructions are in the [README](../README.md).

**Browser captures** — [First prediction](references/explorer/first-cable.png), [reply and explanation](references/explorer/reply.png), [checking two classrooms](references/explorer/rooms.png).

## Before a classroom trial

1. On a test phone, install the pilot build with compatible signing. Start in airplane mode. Check D01–D05, rotate the phone, use TalkBack and large text, force-close, reopen and check saved and guest behavior. No Android device was available to ADB during this run.
2. Rehearse the [facilitator sheet](KONEK-EXPLORER-PILOT.md) with an educator. Keep the feature off in normal distribution until the classroom and device gates are met.
3. Keep delayed review evidence separate from simulated timestamps. A successful software check does not demonstrate that a child learned or retained the material.

---

# KONEK — M0 Test & Audit Report

**Date:** 2026-12-01  
**Milestone:** M0 (Source/License Audit, Engine Verification & Physical Android Feasibility Spike)  
**Status:** Complete — awaiting owner approval at Gate M0 before M1

---

## 1. Environment & Device Baseline

| Item | Observed specification |
|---|---|
| Host OS / CPU / RAM | Windows, Intel Core i3-2100 (2 cores / 4 logical processors), 7.9 GB RAM, 43.9 GB free on `C:` |
| Node / npm / Git | Node `v24.19.0`, `npm.cmd` `11.17.0` (`npm.ps1` blocked by PowerShell policy), Git `2.44.0.windows.1` |
| Java (JDK) | System Temurin `17.0.19`; portable Temurin `21.0.13.1+2` verified via SHA-256 (`bbebea1469996b276683c9299c227b294f85c847039c82633218186a4ad4fbf2`) in `konek-scratch/jdk-21` |
| Android SDK | `%LOCALAPPDATA%\Android\Sdk` (`platforms` `android-33`..`36.1`, `build-tools` `34.0.0`..`37.0.0`, `platform-tools/adb.exe`) |
| Physical phone | Vivo V29e 5G (`V2317`), Android `15` (SDK `35`), `12 GB` RAM, `1080x2400` @ `440 dpi`, `com.google.android.webview` `157.0.8103.50` |

---

## 2. Local Baseline & Fixture Check

- Initialized local-only Git repository in `C:\antigravity-proj\konek` (`main`, commit `5af1576`, no remotes), keeping all 21 V2 baseline files and `first_prompt.txt` unmodified.
- Command: `node --test validation/check-fixtures.mjs`
  - **Exit code:** `0`
  - **Result:** `29 passed, 0 failed, 0 skipped` (`388.9124ms`)

---

## 3. Upstream NetSim Audit (`konek-scratch/netsim-audit`)

- **Repository:** `https://github.com/michael-borck/netsim`
- **Pinned commit SHA:** `c3075e7fe65b7e17515d802eaef625bab751af58` (`2026-08-12 11:54:31 +0800 Point cross-links at borck.education custom domains`)
- **License & dependency audit:**
  - Root `LICENSE`: MIT (`Copyright (c) 2026 Michael Borck`). No extra `LICENSE*`, `NOTICE*`, or `COPYING*` files found.
  - Lockfile (`package-lock.json`, `172` entries): `152 MIT`, `14 ISC`, `3 Apache-2.0`, `2 BSD-3-Clause`, `1 CC-BY-4.0` (`caniuse-lite`, dev-only).
  - Direct dependencies (`react 18.3.1`, `react-dom 18.3.1`, `@xyflow/react 12.11.2`, `@xterm/xterm 5.5.0`, `@xterm/addon-fit 0.10.0`, `zustand 5.0.14`, `fflate`, `lz-string`) are all MIT.
  - Zero external CDN/font URLs in `app.html`, `src/styles.css`, `src/App.tsx`.
  - `.npmrc` sets `bin-links=false`; `package.json` invokes `node node_modules/...` directly with no `preinstall`/`postinstall` scripts (`esbuild@0.21.5` and `fsevents@2.3.3` are dev-only).
  - `npm.cmd audit --omit=dev` -> `found 0 vulnerabilities` (`exit 0`).
- **Coupling audit (`src/engine/`, `src/commands/`, `src/labs/`):**
  - Zero `window`, `document`, `localStorage`, `setTimeout`, `setInterval`, `Date.now`, `performance.now`, `child_process`, `eval`, `fetch`, or `WebSocket` calls.
- **Core symbol map:**
  - `Network`, `WireTransfer` (`src/engine/network.ts`)
  - `Scheduler` (`src/engine/scheduler.ts`)
  - `Device`, `NetInterface`, `Link` (`src/engine/device.ts`)
  - `SwitchDevice`, `ApDevice` (`src/engine/switch.ts`)
  - `IpDevice`, `Host`, `RouterDevice`, `ServerDevice`, `FirewallDevice` (`src/engine/ipdevice.ts`)
  - `createDevice` (`src/engine/factory.ts`), `parseIp`/`parseCidr`/`networkOf`/`ipToString` (`src/engine/ip.ts`)
  - `serializeNetwork`, `restoreNetwork` (`src/engine/serialize.ts`)
  - `Shell` (`src/commands/shell.ts`), `runChecks` (`src/labs/checker.ts`)
- **Upstream install, tests, and build:**
  - `npm.cmd ci` -> `exit 0` (`added 125 packages`)
  - `npm.cmd test` (`node node_modules/vitest/vitest.mjs run`) -> `exit 0`, `7` test files, `72 passed, 0 failed` (`4.88s`)
  - `npm.cmd run build` (`tsc --noEmit && vite build`) -> `exit 0` (`8.09s`; `dist/assets/app-u7l0H_bA.js` `775.07 kB` / `229.44 kB` gzip)

---

## 4. KONEK Acceptance Scenarios (`S01–S14` + `route-vectors.json`)

- **Test file:** `C:\antigravity-proj\konek-scratch\netsim-audit\src\konek-m0-scenarios.test.ts`
- **Command:** `node node_modules/vitest/vitest.mjs run src/konek-m0-scenarios.test.ts --reporter=verbose`
- **Exit code:** `0` (`14 passed`, `1.71s`)

| ID | Outcome | Observed behavior & documented gaps |
|---|---|---|
| `S01` | Pass | Cold ARP request/reply, switch MAC learning (`vlan\|mac`), 4 ICMP wire hops, reply `ttl=64` |
| `S02` | Partial | Warm ARP avoids redundant ARP (`0` ARP frames on 2nd ping). **Gap:** `IpDevice.arpTable` and `SwitchDevice.macTable` never expire entries over virtual time |
| `S03` | Pass | Off-link ping with no gateway returns `'Network is unreachable'` immediately with `0` wire frames |
| `S04` | Pass | Disconnected link fails (`send-error: Destination Host Unreachable` after ARP retries); reconnect succeeds |
| `S05` | Pass | H1 ARPs for gateway `192.168.10.1`; L2 MACs rewritten across R1; L3 preserved; TTL decremented `64 -> 63` |
| `S06` | Pass | Removing R2 return route fails echo; restoring route succeeds (`ttl=62`) |
| `S07` | Pass | Broadcast ARP flooded to H3; learned H1↔H2 unicast ICMP frames isolated from H3 |
| `S08` | Pass | `R1:eth1.up = false` removes route from `lookupRoute` and returns ICMP net unreachable; `up = true` recovers |
| `S09` | Pass | Longest-prefix match matches all 5 `route-vectors.json` vectors (`/32`, `/24`, `/16`, `/0`) |
| `S10` | Pass | Echo with `ttl=1` expires at R1 and returns ICMP `time-exceeded` from `192.168.10.1` |
| `S11` | Partial | Rejects `256.1.1.1` and unsupported CLI atomically without state mutation. **Gap:** NetSim uses Linux `iproute2` CIDR syntax only (no IOS modes or dotted-decimal masks yet) |
| `S12` | Gap | **Unsupported:** Two-switch L2 cycle has no STP or storm bound (`> 20` frames in `1000ms`, `scheduler.pending > 0`) |
| `S13` | Pass | Identical ordered `WireTransfer` traces across runs; virtual clock stays frozen until `advanceTo()` |
| `S14` | Pass | Topology B serialize/restore preserves positions, config, and ping; invalid JSON/header throws cleanly |

---

## 5. Disposable Capacitor 8 Android Spike (`konek-scratch/m0-spike`)

- **Web build:** `npm.cmd run build` (`tsc --noEmit && vite build`) -> `exit 0` (`11.31s`; `dist/index.html` `0.44 kB`, CSS `20.61 kB`, JS `413.68 kB` / `133.59 kB` gzip)
- **Capacitor config:** `@capacitor/core@8.6.3`, `@capacitor/cli@8.6.3`, `@capacitor/android@8.6.3`; telemetry off; `minSdkVersion = 24`, `compileSdkVersion = 36`, `targetSdkVersion = 36`; no `server.url`; verified `assets/public/index.html` inside APK.
- **APK builds (with portable JDK `21.0.13.1+2`):**
  - `gradlew.bat assembleDebug --no-daemon` -> `exit 0` (`10m 43s`), `app-debug.apk` = `4,281,102` bytes (**`4.08 MB`**)
  - `gradlew.bat assembleRelease --no-daemon` -> `exit 0` (`3m 51s`), `app-release-unsigned.apk` = `3,299,054` bytes (**`3.15 MB`**, well under `<= 50 MB` target)

---

## 6. Physical Device Results (Vivo V29e 5G / `V2317`)

- **Install (`adb install -r` of `app-debug.apk`):** `Success` (`exit 0`).
- **Cold launch (`am force-stop io.konek.spike` + `am start -W -n io.konek.spike/.MainActivity`, `LaunchState: COLD`, `TotalTime`, debug APK):**
  - 5 verified cold runs: `1479 ms`, `1377 ms`, `1330 ms`, `1311 ms`, `1172 ms`
  - **Median:** **`1330 ms`** (`1.33 s`; target `<= 3 s`)
  - *(Note: an earlier 5th run with only a 700 ms pause after `force-stop` raced and was re-run cleanly with a 2 s pause.)*
- **Memory (`adb shell dumpsys meminfo io.konek.spike`, settled 4s, `ViewRootImpl: 1`, `WebViews: 1`):**
  - App process `TOTAL PSS`: **`135,226 KB` (`132.1 MB`)**, `TOTAL RSS`: `296,188 KB` (system summary lists `140,887 KB` PSS / `307,320 KB` RSS; WebView sandboxed renderer runs in separate system `com.google.android.webview:sandboxed_process0` processes).
- **Logcat (`adb logcat -d -v brief *:E`):** Zero `chromium`, `Console`, `Capacitor`, or `AndroidRuntime` errors.
- **Owner interactive physical verification (6/6 passed with zero errors):**
  1. Airplane Mode cold launch -> Topo A loaded offline.
  2. Touch pan, drag, pinch-zoom, Fit, `+ PC`, tap-to-`Connect`, `Delete` confirm -> all worked.
  3. Soft keyboard + CLI `ping -c 2 192.168.20.20` (`Topo B`) + Trace timeline -> worked cleanly.
  4. `R1:eth1` admin `DOWN` -> ping failed accurately and link turned red dashed.
  5. Portrait ↔ landscape rotation -> state preserved.
  6. `Save` + force-stop + reopen (IndexedDB reload) + JSON import/invalid JSON rejection -> worked cleanly.
- **Owner UX findings for M2:**
  1. Replace the spike's split input/log CLI feel with a **real desktop-style unified terminal UI** (keeping native IME compatibility).
  2. **Slim down/collapse the upper toolbars in landscape** so they do not occupy excessive vertical canvas space while spanning/hovering.
- **Measurement scope & limits:** Tested `debug` APK on a 12 GB RAM Android 15 phone. Signed `release` APK profiling, 20-device/30-link sustained pan/zoom FPS, 30-minute stability soak, and testing on a 3–4 GB RAM baseline device remain for M2.

---

## 7. M0 Acceptance Gate Summary

| Gate | Status | Evidence |
|---|---|---|
| Hardware | **Pass** | PC + Vivo V29e 5G (`V2317`, Android 15, 12 GB RAM) + toolchain recorded |
| License | **Pass** | NetSim SHA `c3075e7fe65b7e17515d802eaef625bab751af58` MIT; all 172 deps permissive; `0` prod vulns |
| Upstream | **Pass** | `npm ci` (`0`), `npm test` (`7` files / `72` passed, `0`), `npm run build` (`0`) |
| Protocol | **Pass (with M1 gaps logged)** | `14/14` scenario checks run; `S02` aging, `S11` IOS CLI, `S12` L2 loop guard logged for M1 |
| Touch | **Pass** | Verified on Vivo V29e 5G; landscape top-bar height & desktop-like CLI UX noted for M2 |
| APK | **Pass** | Debug (`4.08 MB`) & unsigned release (`3.15 MB`) built; Airplane Mode cold launch verified |
| Storage | **Pass** | IndexedDB force-stop reload + JSON export/import + invalid JSON rejection verified on phone |
| Performance | **Pass (debug baseline)** | `1330 ms` median cold launch, `132.1 MB` app PSS, `3.15 MB` unsigned release APK |
| Architecture | **Recommended (pending approval)** | Option A (TypeScript/React/Vite/Capacitor 8 + audited NetSim core); see `docs/DECISIONS.md` |

---

## 8. Milestone M1 — Headless Vertical Slice Verification (2026-12-01)

- **Scope implemented:** UI-independent engine (`src/engine/*`), PC & IOS-style CLI (`src/commands/*`), MIT license (`LICENSE`) + upstream attribution (`THIRD_PARTY_NOTICES.md`), protocol/CLI traceability (`docs/PROTOCOL_MATRIX.md`, `docs/CLI_SPEC.md`), and deterministic tests (`tests/*`).
- **Coupling check (`Select-String` over `src/engine/*.ts` and `src/commands/*.ts`):** `0` matches for browser globals, wall-clock timers, `child_process`, `eval`, `fetch`, or `WebSocket` (`exit 0`).
- **Checks executed after final edit:**
  - `npm.cmd run typecheck` (`tsc --noEmit`): **exit `0`**
  - `npm.cmd test` (`vitest run`): **exit `0`** — `4` test files, **`26` passed, `0` failed** (`2.60s`):
    - `tests/ip-and-routing.test.ts`: `4` passed (IPv4/mask/host validation + all 5 `route-vectors.json` LPM lookups + admin-down withdrawal)
    - `tests/scenarios-s01-s14.test.ts`: `14` passed (`S01`–`S14` all passing natively, including `S02` `60s` ARP expiry, `S07` `300s` MAC aging, `S11` atomic CLI/mask validation, `S12` L2 switch cycle guard, `S13` deterministic `TraceEvent` + `stepNext()`, `S14` `konek` v1 restore + malformed/>1MB JSON rejection)
    - `tests/cli.test.ts`: `3` passed (PC CLI + Router/Switch IOS modes, `show`, `copy running-config startup-config`, `shutdown`/`no shutdown`, negative mode/port/mask checks)
    - `tests/labs-headless.test.ts`: `5` passed (all 5 MVP labs `L01`–`L05` start failing and pass after headless repair/CLI configuration)
  - `npm.cmd run test:fixtures` (`node --test validation/check-fixtures.mjs`): **exit `0`** — **`29` passed, `0` failed, `0` skipped** (`403.449ms`)

---

## 9. Milestone M2 — Mobile Alpha / MVP Verification (2026-12-01)

- **Scope implemented:**
  - Offline lab catalog & isolated state/probe grader (`src/labs/types.ts`, `catalog.ts`, `grader.ts`, `index.ts`)
  - IndexedDB persistence & strict `konek` v1 JSON export/import (`src/storage/db.ts`, `export.ts`, `index.ts`)
  - Minimal Whiteboard UI (`src/app/styles.css`, `DeviceNode.tsx`, `HomeView.tsx`, `TerminalPanel.tsx`, `InspectorPanel.tsx`, `PacketPanel.tsx`, `LabOverlay.tsx`, `WorkspaceView.tsx`, `App.tsx`, `src/main.tsx`, `index.html`, `vite.config.ts`)
  - Capacitor 8 Android shell (`capacitor.config.ts`, `android/` with `io.konek.app`, `minSdkVersion = 24`, `compileSdkVersion = 36`, `targetSdkVersion = 36`, sticky immersive fullscreen + cutout/IME inset handling)
  - New automated tests (`tests/labs-grader.test.ts`, `tests/storage-validation.test.ts`)
- **Automated verification (after final M2 edit including shared `Exit full` tab-bar button):**
  - `npm.cmd run typecheck` (`tsc --noEmit`): **exit `0`**
  - `npm.cmd test` (`vitest run`): **exit `0`** — `6` test files, **`30` passed, `0` failed**
  - `npm.cmd run test:fixtures` (`node --test validation/check-fixtures.mjs`): **exit `0`** — **`29` passed, `0` failed, `0` skipped** (`241.02ms`)
  - `npm.cmd run build` (`tsc --noEmit && vite build`): **exit `0`** — `dist/index.html` (`0.50 kB`), `dist/assets/index-BzHJiABv.css` (`26.10 kB` / `4.87 kB` gzip), `dist/assets/index-BfbTwVlp.js` (`433.02 kB` / `137.05 kB` gzip)
- **Capacitor sync & APK builds (with portable Temurin JDK `21.0.13.1+2`):**
  - `node node_modules/@capacitor/cli/bin/capacitor sync android`: **exit `0`** (`1.922s`)
  - `gradlew.bat assembleDebug assembleRelease`: **BUILD SUCCESSFUL** (`2m 5s`)
    - `app-debug.apk`: `4,292,679` bytes (**`4.09 MB`**)
    - `app-release-unsigned.apk`: `3,303,394` bytes (**`3.15 MB`**, within `<= 50 MB` target)
- **Physical device verification (`Vivo V29e 5G` / `V2317`, Android `15`, WebView `157.0.8103.50`):**
  - Initial M2 debug APK (`4,286,574` bytes):
    - **5 cold launches** (`am force-stop` + `am start -W`, `LaunchState: COLD`): `1210`, `1206`, `1372`, `1306`, `1288` ms -> **Median `1288 ms` (`1.29 s`)** (target `<= 3 s`)
    - **Settled memory** (`dumpsys meminfo io.konek.app` at 4 s): **`TOTAL PSS: 120,092 KB` (`117.3 MB`)** (summary `126,458 KB` / `123.5 MB`, target `<= 150 MB`), `ViewRootImpl: 1`, `WebViews: 1`
    - **Logcat:** `0` `chromium`, `Capacitor`, `Console`, or `AndroidRuntime` errors
    - Owner confirmed force-stop IndexedDB project reload and reported 3 UI/Android issues.
  - UI/Android fixes APK (`4,292,648` bytes):
    - Playwright checks (`390x844` portrait Saved Projects `Open`/`Delete` alignment + `844x390` landscape Terminal `Full` `844x390` fullscreen): **Pass** (`0` console errors).
    - Reinstalled via `adb install -r` -> cold launch `1360 ms`, `LOGCAT_ERRORS=0`; owner confirmed all 3 fixes work well on-device and requested a shared `Exit full` escape button in the tab bar (`Lab`/`Configure`/`Terminal`/`Packets`).
  - Final M2 APK with shared `Exit full` button (`4,292,679` bytes): verified by `typecheck`, `vitest`, fixture tests, and Gradle `assembleDebug assembleRelease` (`ADB_SKIPPED_NO_DEVICE` — phone unplugged during final build; pending install on next USB connection).
- **Remaining measurement items for M3+:**
  - Install & smoke-test the shared `Exit full` APK build on phone
  - Signed release APK startup/memory profiling, 20-device/30-link sustained pan/zoom FPS check, 30-minute stability soak, and testing on a 3–4 GB RAM baseline Android device

---

## 10. Milestone M3 — Slices 1 & 2: Branding, Device Icons & Course Track (2026-12-01)

- **Scope implemented:**
  - **Slice 1 (Icons & Branding):**
    - Original KONEK Android adaptive launcher icon (`values/ic_launcher_background.xml` `#2563EB`, `drawable/ic_launcher_foreground.xml`, Android 13+ monochrome `drawable/ic_launcher_monochrome.xml`, `mipmap-anydpi-v26/ic_launcher*.xml`, and crisp raster fallback PNGs across `mipmap-mdpi`..`xxxhdpi`); removed default Capacitor Android robot `drawable-v24/ic_launcher_foreground.xml`.
    - Matching inline SVG favicon (`index.html`) and `<KonekLogo />` + upgraded Minimal Whiteboard `DeviceGlyph` silhouettes (`host`, `switch` with port slots, `router`, `server`, `firewall`, `ap`) in `src/app/DeviceNode.tsx`.
  - **Slice 2 (Structured Offline Course):**
    - Added `src/labs/course.ts` (`COURSE_MODULES`, `getLessonForLab`) organizing `L01`–`L05` into **Module 1: Network Fundamentals & Static Routing** with 5 original concept lessons + CLI command cheat sheets, plus honest `Planned · M3` previews for **Module 2 (VLANs & STP)** and **Module 3 (Traceroute, DHCP & DNS/HTTP)**.
    - Updated `HomeView.tsx` (course progress bar, track filter pills, aligned `Lesson` + `Start lab`/`Investigate` buttons, Lesson Concept Card modal) and `LabOverlay.tsx` (collapsible in-lab `Lesson notes` toggle).
    - Added unit test `tests/course-catalog.test.ts`.
- **Verification after final edit:**
  - `npm.cmd run typecheck` (`tsc --noEmit`): **exit `0`**
  - `npm.cmd test` (`vitest run`): **exit `0`** — `7` test files, **`31` passed, `0` failed**
  - `npm.cmd run test:fixtures` (`node --test validation/check-fixtures.mjs`): **exit `0`** — **`29` passed, `0` failed, `0` skipped** (`280.25ms`)
  - `npm.cmd run build` (`tsc --noEmit && vite build`): **exit `0`** — `dist/index.html` (`1.06 kB`), `dist/assets/index-B7DaRkoi.css` (`27.66 kB` / `5.10 kB` gzip), `dist/assets/index-U2C7DwZe.js` (`445.36 kB` / `140.59 kB` gzip)
  - Playwright visual check (`390x844`): verified `<KonekLogo />` header, course progress track, aligned `.lesson-actions` buttons, Lesson Concept Card modal, `L01` canvas with upgraded PC/Switch glyphs (`0` console errors; followed by single-line `.pill` CSS polish + full re-build).
  - Clean Android Gradle build (`gradlew.bat clean assembleDebug assembleRelease`): **BUILD SUCCESSFUL** (`3m 48s`)
    - `app-debug.apk`: `4,233,834` bytes (**`4.04 MB`**)
    - `app-release-unsigned.apk`: `3,243,913` bytes (**`3.09 MB`**)
  - Note: Physical phone install was skipped (`ADB_SKIPPED_NO_DEVICE`) as USB was unplugged; pending on-device verification of the new launcher icon, `Exit full` shared button, and Course Track UI on next USB connection.

---

## 11. Milestone M3 — Slice 3A: Traceroute, 802.1Q VLANs, Trunks & Router-on-a-Stick (2026-12-01)

- **Scope implemented:**
  - Engine 802.1Q & subinterface model (`src/engine/types.ts`, `trace.ts`, `device.ts`, `switch.ts`, `ipdevice.ts`, `serialize.ts`) supporting tagged/native trunk frames, allowed VLAN filtering, isolated per-VLAN ARP/MAC learning, Router-on-a-Stick `<port>.<id>` dot1Q subinterfaces, and v1 JSON serialization/restore.
  - Incrementing-TTL ICMP `traceroute` / `tracert` (`src/commands/traceroute-runner.ts`, `host-cli.ts`, `ios-cli.ts`) plus `show vlan brief`, `show interfaces trunk`, `vlan <id>`, `encapsulation dot1q <id>`, `switchport` commands, and direct `interface <x>` submode switching from `config-if`.
  - Graded M3 labs `L06` (Access VLAN isolation), `L07` (802.1Q trunk + Router-on-a-Stick), and `L08` (Traceroute fault isolation & repair) in `src/labs/` (`types.ts`, `catalog.ts`, `grader.ts`, `course.ts`).
  - UI controls in `InspectorPanel.tsx` (Switch Access/Trunk + Router dot1Q subinterfaces), `PacketPanel.tsx` (`802.1Q VLAN` trace detail), `TerminalPanel.tsx` (autocomplete), `WorkspaceView.tsx` (physical port filtering in Connect modal), and `HomeView.tsx` (`8` live course labs).
- **Verification after final edit:**
  - `npm.cmd run typecheck` (`tsc --noEmit`): **exit `0`**
  - `npm.cmd test` (`vitest run`): **exit `0`** — `8` test files, **`35` passed, `0` failed** (`tests/m3-vlan-traceroute.test.ts` `4/4`, `tests/course-catalog.test.ts` `1/1`, plus all 30 M1/M2 tests)
  - `npm.cmd run test:fixtures` (`node --test validation/check-fixtures.mjs`): **exit `0`** — **`29` passed, `0` failed, `0` skipped** (`482.71ms`)
  - `npm.cmd run build` (`tsc --noEmit && vite build`): **exit `0`** — `dist/index.html` (`1.06 kB`), `dist/assets/index-B7DaRkoi.css` (`27.66 kB` / `5.10 kB` gzip), `dist/assets/index-BJ93kh4n.js` (`473.13 kB` / `147.42 kB` gzip)
  - Playwright visual check (`390x844`): verified `0/8 completed` single-line course progress pill, unlocked Module 2 & 3 lessons, and `L07` Router-on-a-Stick `Configure` subinterface UI (`0` console errors).
  - Android Capacitor sync + Gradle (`gradlew.bat assembleDebug assembleRelease`): **BUILD SUCCESSFUL** (`1m 22s`)
    - `app-debug.apk`: `4,406,693` bytes (**`4.20 MB`**)
    - `app-release-unsigned.apk`: `3,250,757` bytes (**`3.10 MB`**)
  - Note: Phone USB install skipped (`ADB_SKIPPED_NO_DEVICE`) while device unplugged.

---

## 12. Milestone M3 — Slice 3B: Spanning Tree Protocol (STP) (2026-12-02)

- **Scope implemented:**
  - Single-tree STP engine (`src/engine/types.ts`, `trace.ts`, `ipdevice.ts`, `switch.ts`, `network.ts`, `serialize.ts`) with real BPDU exchange (`01:80:c2:00:00:00`), deterministic Root Bridge election (`priority` + lowest MAC tie-break), `root`/`designated`/`alternate` (`blocking`) port roles, link-failure recomputation/unblocking, component-checked switch loop allowance, and v1 JSON save/restore.
  - IOS CLI commands (`spanning-tree mode stp`, `spanning-tree priority <0-61440>`, `no spanning-tree`, `show spanning-tree`) in `src/commands/ios-cli.ts` + autocomplete in `TerminalPanel.tsx`.
  - Graded Lab `L09` (`STP_RING` triangle switches, unlocking Module 2 Lesson `2.3`) in `src/labs/` (`types.ts`, `catalog.ts`, `grader.ts`, `course.ts`).
  - UI controls in `InspectorPanel.tsx` (Spanning Tree toggle, priority selector, role/state list), `PacketPanel.tsx` (`STP` filter), and `WorkspaceView.tsx` (amber dashed `BLK` edges).
- **Verification after final edit:**
  - `npm.cmd run typecheck` (`tsc --noEmit`): **exit `0`**
  - `npm.cmd test` (`vitest run`): **exit `0`** — `9` test files, **`38` passed, `0` failed** (`tests/m3-stp.test.ts` `3/3`, plus all M1/M2/3A tests)
  - `npm.cmd run test:fixtures` (`node --test validation/check-fixtures.mjs`): **exit `0`** — **`29` passed, `0` failed, `0` skipped** (`1033.95ms`)
  - `npm.cmd run build` (`tsc --noEmit && vite build`): **exit `0`** — `dist/index.html` (`1.06 kB`), `dist/assets/index-B7DaRkoi.css` (`27.66 kB` / `5.10 kB` gzip), `dist/assets/index-CcaoRGZs.js` (`488.66 kB` / `151.24 kB` gzip)
  - Note: Android APK build & phone install deferred until M3 Slice 3C completion per owner direction.

---

## 13. Milestone M3 — Slice 3C & Complete M3 Beta Verification (2026-12-02)

- **Scope implemented (Slice 3C — Services & Virtual Server):**
  - Service tracing (`dhcp`, `dns`, `tcp`, `http`), pool/range validation on `DHCPREQUEST`, `releaseDhcp()`, and HTTP `200 OK` (`/` & `/index.html`) vs `404 Not Found` (unknown paths) in `src/engine/trace.ts` & `src/engine/ipdevice.ts`.
  - Host CLI runners in `src/commands/service-runners.ts` & `src/commands/host-cli.ts` (`ipconfig /renew`, `ipconfig /release`, `nslookup`, `curl` / `http`, DNS display in `ipconfig`).
  - Graded M3 labs `L10` (`SVC_DHCP` dynamic addressing) and `L11` (`SVC_WEB` DNS + HTTP 200/404) unlocking Module 3 Lessons `3.2` and `3.3` in `src/labs/` (`ALL_LABS`: `11` complete labs across Modules 1–3).
  - UI updates: `+ Server` toolbar button (`WorkspaceView.tsx`), host `Gateway & DNS client` + `Renew DHCP`/`Release DHCP` and server `DHCP Server`, `DNS Server (A records)`, `HTTP Server` cards (`InspectorPanel.tsx`), `SVC` trace filter (`PacketPanel.tsx`), and terminal autocomplete (`TerminalPanel.tsx`).
- **Automated verification after final edit:**
  - `npm.cmd run typecheck` (`tsc --noEmit`): **exit `0`**
  - `npm.cmd test` (`vitest run`): **exit `0`** — `10` test files, **`41` passed, `0` failed** (`tests/m3-services.test.ts` `3/3`, `tests/m3-stp.test.ts` `3/3`, `tests/m3-vlan-traceroute.test.ts` `4/4`, `tests/course-catalog.test.ts` `1/1`, plus all 30 M1/M2 tests)
  - `npm.cmd run test:fixtures` (`node --test validation/check-fixtures.mjs`): **exit `0`** — **`29` passed, `0` failed, `0` skipped** (`688.58ms`)
  - `npm.cmd run build` (`tsc --noEmit && vite build`): **exit `0`** — `dist/index.html` (`1.06 kB`), `dist/assets/index-B7DaRkoi.css` (`27.66 kB` / `5.10 kB` gzip), `dist/assets/index-CPqRgiQm.js` (`509.13 kB` / `156.60 kB` gzip)
- **Visual & Android APK build (Complete M3):**
  - Playwright visual check (`390x844`): verified `0/11 completed` across all 3 completed Course Modules, `L11` (`SRV1` server silhouette, `+ Server` button, and DHCP/DNS/HTTP server controls) with `0` console errors.
  - Capacitor sync (`1.621s`) + Android Gradle (`gradlew.bat assembleDebug assembleRelease`): **BUILD SUCCESSFUL** (`1m 31s`)
    - `app-debug.apk`: `4,417,756` bytes (**`4.21 MB`**)
    - `app-release-unsigned.apk`: `3,259,925` bytes (**`3.11 MB`**, well within `<= 50 MB` target)
  - Physical device verification status: `ADB_SKIPPED_NO_DEVICE` (ready for user USB install & acceptance testing across M3).

---

## 14. Milestone M4 — Wireless AP & Core M4 Suites (`L12`–`L17`, 2026-12-02)

- **Scope implemented (Slices 4A–4D):**
  - **Slice 4A (Wireless AP & Wi-Fi Links, `L12`):** Logical `ApDevice` (`eth0` wired uplink, `wlan1..6` radios, Open/WPA2-PSK, channel, radio toggle), `Host` `wlan0`, link medium validation, dotted cyan `Wi-Fi` canvas edges vs solid wired Ethernet cables, `Wi-Fi` trace filter + `L2 Medium` detail, `wifi status`/`wifi connect`/`show wireless`, and Course Module 4 Lesson `4.1 · L12`.
  - **Slice 4B (Dynamic Routing, `L13`–`L14`):** RIPv2 polish + Single-Area OSPF Area 0 (`ospf-hello`, `ospf-lsa` seq-guarded flooding, Dijkstra SPF, topology-change failover), AD precedence (`C < S < O < R`), `router rip`/`router ospf`/`show ip protocols`/`show ip ospf neighbor`, `RTG` trace filter, and Lessons `4.2 · L13` & `4.3 · L14`.
  - **Slice 4C (Firewall ACLs & Overload NAT/PAT, `L15`–`L16`):** `+ Firewall` toolbar button, forward ACL filtering (`access-list`, `show access-lists`) with `acl-deny` traces, Overload NAT/PAT (`ip nat inside source overload`, `show ip nat translations`) with colliding PAT source-port remapping, `SEC` trace filter, and Course Module 5 Lessons `5.1 · L15` & `5.2 · L16`.
  - **Slice 4D (Dual-Stack IPv6, NDP & ICMPv6, `L17`):** `U128` IPv6 parser/compressor (`src/engine/ipv6.ts`), `NetInterface.ipv6`, `ndp-ns`/`ndp-na` Neighbor Discovery, `ipv6 unicast-routing`, dual-stack `ping`/`tracert`/`ndp -a`/`show ipv6 ...`, `IPv6` trace filter, and Lesson `5.3 · L17` (`17` complete labs across Modules 1–5).
  - **UI Polish Batch (9acad2e + uniform badges):** Displayed lab IDs (`L01`–`L17`) on Home, preserved Home scroll position & filter across workspace navigation, fixed `← Home` overlap on long lab titles in portrait/landscape, and unified Lab Check `PASS`/`FAIL` pills (`54px × 24px`).
- **Automated verification after final edit:**
  - `npm.cmd run typecheck` (`tsc --noEmit`): **exit `0`**
  - `npm.cmd test` (`vitest run`): **exit `0`** — `14` test files, **`52` passed, `0` failed** (`m4-wireless.test.ts` `2/2`, `m4-routing.test.ts` `4/4`, `m4-security-nat.test.ts` `3/3`, `m4-ipv6.test.ts` `2/2`, plus all M1–M3 suites)
  - `npm.cmd run test:fixtures` (`node --test validation/check-fixtures.mjs`): **exit `0`** — **`29` passed, `0` failed, `0` skipped** (`298.21ms`)
  - `npm.cmd run build` (`tsc --noEmit && vite build`): **exit `0`** — `dist/index.html` (`1.06 kB`), `dist/assets/index-fJ7eL26j.css` (`28.09 kB` / `5.18 kB` gzip), `dist/assets/index-DPpKqH3e.js` (`583.47 kB` / `175.41 kB` gzip)
  - Playwright mobile check (`390x844`): confirmed `0/17 completed` (`4.1 · L12`–`5.3 · L17`), `Wi-Fi ·` dotted edge + `+ AP`/`+ Firewall`, and `L17` `Apply IPv6` / `Set v6 gw` UI (`0` console errors/warnings).

---

## 15. Milestone M5 — Release Readiness, UX Polish & Compatibility Matrix (2026-12-02)

- **Scope implemented (M5):**
  - **Cisco-Style CLI & Tab Completions (`src/commands/ios-cli.ts`, `src/app/TerminalPanel.tsx`):** Enabled read-only `show` commands in `user` EXEC mode (`show running-config` stays restricted to `privileged`), added `do show <command>` in `config` and `config-if` modes, and expanded Tab completions across `pc`, `user`, `privileged`, `config`, and `config-if` modes for all M4/M5 features.
  - **Configure Confirmation Feedback & Accessibility (`src/app/InspectorPanel.tsx`, `src/app/styles.css`):** Added tactile button confirmation (`button.btn-confirmed` with `✓ Applied`/`✓ Saved`/`✓ Added`/`✓ Enabled`/`✓ Renamed`/`✓ Updated`/`✓ Renewed`/`✓ Released`), auto-clearing `.status-banner.ok` confirmation banner, `button:disabled` styling, and `@media (prefers-reduced-motion: reduce)` overrides.
  - **Workspace Undo/Redo & Enhanced Accessible Device List (`src/app/WorkspaceView.tsx`):** Added 30-step topology/config snapshot history (`↶ Undo` / `↷ Redo` toolbar controls + `Ctrl/Cmd+Z`, `Ctrl/Cmd+Y`, `Ctrl/Cmd+Shift+Z`), a 1-tap `Devices` toolbar trigger, and enhanced non-drag device rows showing primary IPv4/IPv6/SSID label, `UP`/`DOWN` status, and a direct `Connect` workflow.
  - **Teacher Custom Lab Import/Export (`konek-lab` v1):** Extended `src/labs/types.ts` & `catalog.ts`, added strict schema/check validation and starter lab builder in `src/storage/export.ts`, added IndexedDB v2 `customLabs` store in `src/storage/db.ts`, wired `Custom / Teacher labs` UI in `App.tsx`, `HomeView.tsx`, and `WorkspaceView.tsx`, and added secret-export notices.
  - **Scale Benchmarks, Docs & Release Signing:** Added `tests/m5-release.test.ts` (including **20-device / 30-link** target and **50-device / 100-link** stretch topologies), created root `README.md`, updated `docs/CLI_SPEC.md`, and added optional `keystore.properties` release signing in `android/app/build.gradle` (untracked in `.gitignore`).
- **Automated & Visual Verification after final code edit:**
  - `npm.cmd run typecheck` (`tsc --noEmit`): **exit `0`**
  - `npm.cmd test` (`vitest run`): **exit `0`** — `15` test files, **`55` passed, `0` failed** (`17.73s`; `tests/m5-release.test.ts` `3/3`, including 20-device/30-link and 50-device/100-link topology tests in `628ms`)
  - `npm.cmd run test:fixtures` (`node --test validation/check-fixtures.mjs`): **exit `0`** — **`29` passed, `0` failed, `0` skipped** (`1176.28ms`)
  - `npm.cmd run build` (`tsc --noEmit && vite build`): **exit `0`** — `dist/index.html` (`1.06 kB`), `dist/assets/index-BJfZGdYa.css` (`28.62 kB` / `5.36 kB` gzip), `dist/assets/index-Yq4CNAfk.js` (`602.35 kB` / `180.35 kB` gzip)
  - **Playwright Mobile Viewport (`390×844` & `844×390`):** Verified `0/17 completed`, `Devices (3)` modal (`UP` pill + `Connect`), `L17` `Apply IPv6` `.btn-confirmed` (`✓ Applied`) + `.status-banner.ok`, `+ PC` -> `Undo` -> `Redo`, `Export as Teacher Lab` (`konek-lab`) -> Home import -> `Custom / Teacher labs (1)` IndexedDB persistence, landscape `844×390` bar with `↶`/`↷` (`0` overlaps), and `0` console errors / `0` warnings.
- **Android Build & Physical Device Metrics:**
  - Capacitor sync (`npx.cmd cap sync android`): `0.797s`
  - Gradle (`.\gradlew.bat assembleDebug assembleRelease` with Temurin JDK 21): **BUILD SUCCESSFUL in 3m 44s** (`216` actionable tasks)
    - `app-debug.apk`: **`4,446,531` bytes** (`4.24 MB`)
    - `app-release-unsigned.apk`: **`3,283,789` bytes** (`3.13 MB`, within `<= 50 MB` budget)
  - Physical phone install & benchmark (`io.konek.app` on Android 15 test device, `adb install -r`): `Success`
    - 5 cold launches (`am start -W`): `2489 ms`, `1638 ms`, `1642 ms`, `1878 ms`, `1603 ms` — **Median: `1642 ms`** (`<= 3000 ms` budget)
    - Memory (`dumpsys meminfo`): **`TOTAL PSS: 127,223 KB` (`124.2 MB`)** (`TOTAL RSS: 296,328 KB`, `ViewRootImpl: 1`, `WebViews: 1`, within `<= 150 MB` target)
    - Logcat app check: `APP_LOGCAT_ERRORS=0` (stock Android WebView offline `variations_seed_loader` and `am` `VM exiting` info lines excluded).

| Compatibility / Gate Area | Status | Notes |
|---|---|---|
| Offline First Launch & Storage | **Verified** | Bundled Vite + Capacitor assets, IndexedDB v2 (`projects`, `labProgress`, `customLabs`) |
| Portrait (`390×844`) & Landscape (`844×390`) | **Verified** | 0 overlaps, compact landscape bar with Undo/Redo & `Exit full` terminal control |
| Scale Targets (`20/30` & stretch `50/100`) | **Verified (Engine)** | Deterministic ping & bounded trace log (`<= 500`) pass in Vitest; interactive 50-node touch drag profiling on low-RAM phones remains manual |
| Signed Release APK | **Ready** | `app-release-unsigned.apk` builds cleanly; add local `android/keystore.properties` when ready to sign for distribution |

---

## 16. Milestone M6 Enhancements — Port Security, Animated Packet Flow, Native JSON File I/O, Lab Builder & CI (2026-12-02)

- **Scope implemented (M6):**
  - **Switch Port Security & Module 6 Labs (`L18`–`L20`):** Implemented per-port MAC lock (`maximum 1..16`, `restrict` drop+count vs `shutdown` `err-disabled` + `no shutdown` recovery) in `src/engine/switch.ts` & `serialize.ts`, IOS CLI (`switchport port-security`, `show port-security`) in `src/commands/ios-cli.ts`, Inspector controls in `InspectorPanel.tsx`, and Module 6 (`MOD-6`: `L18` Port Security, `L19` OSPF + TCP/80 ACL troubleshooting, `L20` Dual-Stack Edge NAT & IPv6 troubleshooting) expanding the course to **`20` labs across `6` modules**.
  - **Animated Canvas Packet Dots & Hop Highlight:** Added custom edge `src/app/PacketEdge.tsx` with SVG `<animateMotion>` packet pulses driven by `onWireTransfer` and trace-to-canvas `.wb-node.hop-active` / edge glow synced with `PacketPanel.tsx` & `WorkspaceView.tsx` (respects `prefers-reduced-motion`).
  - **Native `.json` File Export/Share & Picker (`src/storage/file-io.ts`):** Added Web Share / Blob `.json` download (`Save / Share .json`), `1 MB`-guarded file picker (`Pick .json file` / `Load .json file`), and `Copy JSON` across `HomeView.tsx` and `WorkspaceView.tsx`.
  - **Interactive Teacher Lab Builder (`src/app/LabBuilderModal.tsx`):** Visual builder for editing Title, Mode, Objectives, Hints, Explanation, and adding/removing typed checks before saving directly to `Custom / Teacher labs` or sharing `.json`.
  - **GitHub Actions CI (`.github/workflows/ci.yml`):** Automated `verify` (`typecheck`, `test`, `test:fixtures`, `build`) + `android-apk` artifact builds on push/PR.
- **Verification after final code edit:**
  - `npm.cmd run typecheck` (`tsc --noEmit`): **exit `0`**
  - `npm.cmd test` (`vitest run`): **exit `0`** — `16` test files, **`59` passed, `0` failed** (`13.85s`; `tests/m6-enhancements.test.ts` `3/3`)
  - `npm.cmd run test:fixtures` (`node --test validation/check-fixtures.mjs`): **exit `0`** — **`29` passed, `0` failed, `0` skipped** (`492.35ms`)
  - `npm.cmd run build` (`tsc --noEmit && vite build`): **exit `0`** — `dist/index.html` (`1.30 kB`), `dist/assets/index-DNJl7jdd.css` (`29.88 kB` / `5.56 kB` gzip), `dist/assets/index-ClyM4NmI.js` (`635.66 kB` / `188.66 kB` gzip)
  - **Playwright (`390×844`):** Verified `0/20 completed` (`L18`–`L20`), `Pick .json file`, `L18` `Port-Sec OFF` -> `Port-Sec ON`, `H1` ping trace tap highlighting `.wb-node.hop-active`, and `More` -> `Build Teacher Lab` -> `Add check` -> `Save to Custom Labs` persistence on Home (`0` console errors / `0` warnings).
  - **Capacitor & Android APK:** `npx.cmd cap sync android` (`0.255s`), `.\gradlew.bat assembleDebug` **BUILD SUCCESSFUL in 2m 42s** — `app-debug.apk`: **`4,456,541` bytes** (`4.25 MB`); ADB `AUTH_DEVICES=0` (phone disconnected during run, ready to install).

---

## 17. Animated Moving Envelope (`✉ Send` Simple PDU Simulation, 2026-12-02)

- **Scope implemented:**
  - **Real-Engine Simple PDU Helper (`src/engine/pdu.ts`):** `sendSimplePdu()` executes real ICMPv4 (or ICMPv6 fallback) probes between L3 endpoints, rejects L2 switches/APs cleanly, and inspects trace events (`acl-deny`, `drop`, `route-miss`, `ttl-exceeded`, `arp-timeout`, `ndp-timeout`, `auth-fail`) to attribute drops to the exact device.
  - **SVG Envelope Edge Animation (`src/app/PacketEdge.tsx`):** Replaced pulse circle with a color-coded `22×15` SVG envelope (`✉`) gliding via pure SVG `<animateMotion>` along wired Ethernet and dotted Wi-Fi links, plus active edge highlight (CSP-clean, hidden under `@media (prefers-reduced-motion: reduce)`).
  - **Paced Hop-by-Hop Queue & Node Highlights (`src/app/WorkspaceView.tsx`, `src/app/DeviceNode.tsx`, `src/app/styles.css`):** Added `✉ Send` in portrait/landscape toolbars and Accessible Devices modal, source selection ring (`.wb-node.pdu-src`), drop ring (`.wb-node.drop-active`), and a bounded 24-entry hop playback queue with live `✉ <PROTO> <FROM> → <TO>` toast and delivery/drop status banner.
- **Verification after final code edit:**
  - `npm.cmd run typecheck` (`tsc --noEmit`): **exit `0`**
  - `npm.cmd test` (`vitest run`): **exit `0`** — `17` test files, **`63` passed, `0` failed** (`8.58s`; `tests/pdu-animation.test.ts` `4/4` covering Wi-Fi+wired delivery, L15 ACL drop attribution, ICMPv6 fallback, and L2 rejection)
  - `npm.cmd run test:fixtures` (`node --test validation/check-fixtures.mjs`): **exit `0`** — **`29` passed, `0` failed, `0` skipped** (`456.01ms`)
  - `npm.cmd run build` (`tsc --noEmit && vite build`): **exit `0`** — `dist/index.html` (`1.30 kB`), `dist/assets/index--EoaIT8y.css` (`30.07 kB` / `5.59 kB` gzip), `dist/assets/index-BqbcVNA-.js` (`643.28 kB` / `190.82 kB` gzip)
  - **Playwright (`390×844` & `844×390`):** Verified Topo B `✉ Send` `H1` -> `H2` (`.wb-node.pdu-src`, `g.packet-dot animateMotion`, `.packet-toast`, `✓ Delivered: H1 → H2 (192.168.20.20, 1280ms)`), L2 `S1` rejection banner, L05 `H1` -> `H2` drop attribution (`✗ Dropped at R1: no usable route to 192.168.20.20` + `.wb-node.drop-active`), landscape toolbar (`10` buttons, `0` overlaps), and `0` console errors / `0` warnings.
  - **Capacitor & Android APK:** `npx.cmd cap sync android` (`0.431s`), `.\gradlew.bat assembleDebug` **BUILD SUCCESSFUL in 1m 20s** — `app-debug.apk`: **`4,459,064` bytes** (`4.25 MB`). Connected test phone `adb install -r`: `Success`, `am start -n io.konek.app/.MainActivity` dispatched before USB went offline (`AUTH_DEVICES=0`; `APP_LOGCAT_ERRORS=0`).

---

## 18. Slower Envelope Pacing & Cisco-Inspired 8-Module Curriculum (`B01`–`B04`, `L21`–`L22`, 2026-12-02)

- **Scope implemented:**
  - **Slower, Smoother Packet Envelope (`src/app/WorkspaceView.tsx`, `src/app/PacketEdge.tsx`):** Tuned hop pacing to `1250ms` at `1x` (`2500ms` at `0.5x`, `625ms` at `2x`; toast hold `2600ms`) with spline-eased `<animateMotion>` (`1170ms` at `1x`) and a larger `24×16` envelope icon with soft halo backing.
  - **Cisco-Style Beginner-to-Mastery Course (`src/labs/course.ts`, `src/labs/catalog.ts`, `src/labs/types.ts`, `src/app/HomeView.tsx`, `src/app/styles.css`):** Expanded KONEK from `6` modules / `20` labs to **`8` modules / `26` hands-on labs**:
    - Added **Module 0 (`MOD-0`: Start Here — Networking Basics)** with `B01` (first cable & ping), `B02` (OSI layers & default gateway), `B03` (`/26` IPv4 subnetting), and `B04` (Cisco IOS CLI mode hierarchy `>`, `#`, `(config)#`, `(config-if)#`).
    - Added **Module 7 (`MOD-7`: Capstone — Small Office & Branch Networks)** with `L21` (hybrid wired + WPA2 Wi-Fi + DNS/HTTP office LAN) and `L22` (full-stack VLAN + ACL + Overload NAT troubleshooting).
    - Added Home Quick-Start card (`Read Lesson 0.1` / `Start First Lab (B01)`), lesson difficulty pills (`Beginner` / `Intermediate` / `Advanced`), **Real-world analogy** callout cards, and numbered **Step-by-step lab guides**.
- **Verification after final code edit:**
  - `npm.cmd run typecheck` (`tsc --noEmit`): **exit `0`**
  - `npm.cmd test` (`vitest run`): **exit `0`** — `18` test files, **`66` passed, `0` failed** (`15.46s`; `tests/cisco-curriculum.test.ts` `3/3` grading all 6 new labs `B01`–`B04`, `L21`–`L22` from initial FAIL to solved PASS)
  - `npm.cmd run test:fixtures` (`node --test validation/check-fixtures.mjs`): **exit `0`** — **`29` passed, `0` failed, `0` skipped** (`422.37ms`)
  - `npm.cmd run build` (`tsc --noEmit && vite build`): **exit `0`** — `dist/index.html` (`1.30 kB`), `dist/assets/index-CnCY7ZXy.css` (`30.59 kB` / `5.67 kB` gzip), `dist/assets/index-D4OMhN8g.js` (`666.04 kB` / `196.92 kB` gzip)
  - **Playwright (`390×844`):** Verified `0/26 completed`, Quick-Start card (`Start First Lab (B01)`), all `8` modules (`Module 0` through `Module 7`), `Read Lesson 0.1` (`Beginner` pill, `Real-world analogy`, `3` step-by-step items), Topo B `✉ Send` `H1` -> `H2` envelope `animateMotion dur="1170ms"` + `✓ Delivered: H1 → H2 (192.168.20.20, 1280ms)`, and `0` console errors / `0` warnings.
  - **Capacitor & Android APK:** `npx.cmd cap sync android` (`0.618s`), `.\gradlew.bat assembleDebug` **BUILD SUCCESSFUL in 2m 30s** — `app-debug.apk`: **`4,466,397` bytes** (`4.26 MB`); `AUTH_DEVICES=0` (ready for USB install).

---

## 19. v1.0 Pre-Release Bundle & Final Release Readiness Checklist (2026-12-02)

- **Scope implemented:**
  - **Cisco IOS Realism (`src/commands/ios-cli.ts`, `src/app/TerminalPanel.tsx`):** Added `show cdp neighbors` (Router/Switch/Firewall/AP/Host discovery table), `write memory` / `wr` / `copy run start`, `show startup-config`, and `reload` (restores dynamic tables + replays saved `startupConfig` cleanly), plus Tab autocomplete entries.
  - **Stacked OSI / TCP-IP PDU Inspector (`src/app/PacketPanel.tsx`, `src/app/styles.css`):** Upgraded expanded trace rows into stacked Layer 4+ / Layer 3 / Layer 2 / Layer 1 OSI cards highlighting drops in red.
  - **Floating Canvas Controls, `Ports` Toggle & Haptics (`src/app/WorkspaceView.tsx`, `src/app/styles.css`):** Added `.canvas-controls` bar (`▶ Play`/`⏸ Pause`, `Step`, `0.5×`/`1×`/`2×`, `Ports` label toggle) and `prefers-reduced-motion`-safe `navigator.vibrate` haptics on link attach, PDU delivery/drop, and lab pass.
  - **Random Outage Challenge (`src/labs/outage.ts`, `src/labs/index.ts`, `src/app/App.tsx`):** Added 6 randomized real-fault scenarios (`OUTAGE-1`..`OUTAGE-6`: shutdown uplink, bad gateway, missing return route, bad WPA2 passphrase, firewall HTTP block, switch VLAN mismatch).
  - **Offline Subnet Calculator & Drill + Mastery Ranks (`src/app/SubnetDrillModal.tsx`, `src/app/HomeView.tsx`):** Added IPv4 CIDR calculator (`/24`–`/30` presets) + multiple-choice practice drill, Mastery Rank pill (`Novice` -> `Network Architect`), and module completion badges.
- **Final Release Readiness Checklist (Verified After Last Code Edit):**

| Gate | Command / Check | Observed Result |
|---|---|---|
| TypeScript | `npm.cmd run typecheck` (`tsc --noEmit`) | **PASS** (exit `0`) |
| Unit & Integration Tests | `npm.cmd test` (`vitest run`) | **PASS** (`19` files, `69` passed, `0` failed, `9.59s`) |
| Golden Engine Fixtures | `npm.cmd run test:fixtures` | **PASS** (`29` passed, `0` failed, `438.88ms`) |
| Production Bundle | `npm.cmd run build` | **PASS** (`dist/index.html` `1.30 kB`, CSS `31.51 kB`, JS `681.51 kB`) |
| Dependency Security | `npm.cmd audit --omit=dev` | **PASS** (`0` vulnerabilities) |
| Portrait Mobile QA | Playwright (`390×844`) | **PASS** (`Rank: Novice`, `0/26`, `Subnet Drill` `192.168.50.64/26`, `Random Outage`, `Ports` toggle `4` pills, `2×` toggle, `✉ Send` delivery, `.osi-stack` L1/L3/L4 layers, IOS `show cdp neighbors` & `write memory`) |
| Landscape Mobile QA | Playwright (`844×390`) | **PASS** (`10` landscape bar buttons, `0` overlaps, `0` console errors / `0` warnings) |
| Android Debug & Release APKs | `cap sync` (`0.32s`) + `assembleDebug assembleRelease` (`2m 57s`, `lintVitalRelease`) | **PASS** (`app-debug.apk`: `4,471,847` bytes / `4.26 MB`; `app-release-unsigned.apk`: `3,305,553` bytes / `3.15 MB`; `AUTH_DEVICES=0` at verification) |

---

## 20. Beginner Self-Sufficiency & Career Reference Release Gate (2026-12-02)

- **Scope implemented:**
  - **100% Lesson Walkthrough Coverage (`src/labs/course.ts`):** Added `level` (`Beginner` / `Intermediate` / `Advanced`), plain-English `analogy`, and numbered `tryItSteps` across all `20` lessons in `MOD-1`–`MOD-6` (`L01`–`L20`) so all **`26` lessons across `8` modules** share uniform step-by-step guidance.
  - **Offline Career & Reference Guide (`src/app/CareerGuideModal.tsx`, `src/app/HomeView.tsx`):** Added a 3-tab modal covering **Job Roadmap** (`6` Help Desk L2 / NOC Tier-1 / Junior Network Tech requirements mapped to KONEK + *Beyond this simulator* hardware/ops roadmap), **Error Decoder** (`8` common errors & first checks), and **Interview Q&A** (`10` collapsible questions).
- **Final Release Verification After Last Code Edit:**
  - `npm.cmd run typecheck`: **exit `0`**
  - `npm.cmd test`: **exit `0`** — `19` test files, **`70` passed, `0` failed** (`13.13s`; `tests/course-catalog.test.ts` `2/2` validating all 26 lessons + Career Guide datasets)
  - `npm.cmd run test:fixtures`: **exit `0`** — **`29` passed, `0` failed** (`332.89ms`)
  - `npm.cmd run build`: **exit `0`** — `dist/index.html` (`1.30 kB`), `dist/assets/index-SHZM2d6T.css` (`31.51 kB` / `5.81 kB` gzip), `dist/assets/index-BWWzCkxu.js` (`700.06 kB` / `207.78 kB` gzip)
  - `npm.cmd audit --omit=dev`: **exit `0`** (`found 0 vulnerabilities`)
  - **Playwright (`390×844`):** Verified `1.1 · L01` (`Beginner`, analogy, `3` walkthrough steps), `5.3 · L17` (`Advanced`, analogy, `3` walkthrough steps), `Career Guide` (`Job Roadmap` 6 skills + Beyond, `Error Decoder` 8 errors, `Interview Q&A` 10 accordions), and `0` console errors / `0` warnings.
  - **Android Debug & Release APKs:** `npx.cmd cap sync android` (`2.29s`) + `.\gradlew.bat assembleDebug assembleRelease` **BUILD SUCCESSFUL in 2m 11s** — `app-debug.apk`: **`4,479,119` bytes** (`4.27 MB`); `app-release-unsigned.apk`: **`3,311,689` bytes** (`3.16 MB`, `<= 50 MB` budget); `AUTH_DEVICES=0`.

---

## 21. Layer 3 Switch (`l3switch` + `L24`), Challenge Recovery & UI/UX Enhancements (2026-12-02)

- **Scope implemented:**
  - **Track A1 — Saved Challenge & Teacher Lab Recovery (`src/storage/db.ts`, `src/storage/project-restore.ts`, `src/app/WorkspaceView.tsx`, `src/app/App.tsx`):** Persists an `exercise` snapshot (`LabDefinition`) when saving dynamic challenges or teacher labs, restores it first (plus legacy `OUTAGE-1..6` reconstruction), and recovers non-destructively into Sandbox when an unknown/deleted exercise ID has no snapshot.
  - **Track A2 — Stale Lab Check Prompt (`src/app/labState.ts`, `src/app/WorkspaceView.tsx`, `src/app/LabOverlay.tsx`):** Computes position-independent topology/config fingerprints so edits after grading show `Last check · Incomplete/Passed` and `"Network changed. Check lab again."`, clearing when re-checked, reset, or undone back to the graded state.
  - **Track A3 — Accessible Trace Rows & Filter Empty State (`src/app/PacketPanel.tsx`, `src/app/styles.css`):** Replaced clickable `<div>` trace rows with native `<button class="trace-row-btn" aria-expanded>` disclosures + `:focus-visible` styling and added a filter-specific empty state with a **Show all** button.
  - **Track A4 — Dynamic Home Next-Lesson Banner (`src/labs/course.ts`, `src/app/HomeView.tsx`):** Added `findNextUnfinishedLesson` so the Home course card advances with learner progress and respects the selected track filter (`All`, `Learning`, `Troubleshooting`).
  - **Track B1 & B2 — Unified Add Device Modal & Smart Port Picker (`src/app/WorkspaceView.tsx`, `src/app/portPicker.ts`):** Replaced split portrait/landscape device-add controls with a single `+ Add device` accessible modal across all 7 device kinds (with descriptions + Escape/backdrop close + focus restoration); added `selectDefaultPortPair` and `validatePortPair` to pick compatible media automatically, disable invalid port pairs with clear reasons, and keep the modal open with inline errors if `connect()` rejects a link.
  - **Track B3 — Inline Inspector Guidance (`src/app/InspectorPanel.tsx`):** Added 1-line descriptions and expandable `<details class="help-details"><summary>Example</summary>` blocks on Switch port mode, Gateway/DNS client, DHCP Server, DNS Server, HTTP Server, and Layer 3 Routing & SVIs.
  - **Hardware Expansion — Layer 3 Multilayer Switch (`src/engine/l3switch.ts`, `src/commands/ios-cli.ts`, `src/labs/catalog.ts`, `src/labs/grader.ts`, `src/labs/course.ts`):** Added `L3SwitchDevice` (`l3switch`) supporting `ip routing`, `Vlan<id>` SVIs, per-VLAN ARP resolution, longest-prefix SVI + static routes, IOS CLI (`interface vlan <id>`, `ip routing`, `ip route`, `show ip route`, `show ip interface brief`, `show running-config`, `reload`), `Layer 3 Routing & SVIs` inspector card, custom SVG glyph, and Lab `2.4 · L24` (`MOD-2`, expanding KONEK to **28 labs across 9 modules**).
- **Verification After Last Code Edit:**
  - `npm.cmd run typecheck` (`tsc --noEmit`): **PASS** (exit `0`)
  - `npm.cmd test` (`vitest run`): **PASS** (`23` test files, **`85` passed, `0` failed**, `11.50s` — includes `tests/saved-challenge-recovery.test.ts` `5/5`, `tests/l3-switch.test.ts` `3/3`, `tests/ux-enhancements.test.ts` `3/3`, `tests/course-catalog.test.ts` `2/2` updated to `28` lessons)
  - `npm.cmd run test:fixtures` (`node --test validation/check-fixtures.mjs`): **PASS** (**`29` passed, `0` failed, `0` skipped**, `434.94ms`)
  - `npm.cmd run build` (`tsc --noEmit && vite build`): **PASS** (`dist/index.html` `1.30 kB`, CSS `32.62 kB` / `6.01 kB` gzip, JS `734.36 kB` / `216.06 kB` gzip)
  - **Playwright Mobile QA (`390×844` portrait & `844×390` landscape):** Verified `0/28 completed`, Track A4 `Troubleshooting` filter -> `L02`, Track A1 Random Outage save/reopen keeping `Lab` tab + checks, Track B1 7-device `+ Add device` modal + `Escape` focus return, `L24` stale check banner (`Network changed. Check lab again.`), `<details>` help toggle, Track A3 `.trace-row-btn[aria-expanded="true"]` + `Show all` empty filter, Track B2 invalid Wi-Fi port pairing disabled inline, landscape toolbar (`10` buttons, `0` overflow), and **`0` console errors / `0` warnings**.
  - **Capacitor & Android Debug APK:** `npx.cmd cap sync android` (`15.55s`), cached Gradle `8.14.3` `gradle.bat assembleDebug --no-daemon` **BUILD SUCCESSFUL in 4m 59s** (`app-debug.apk`: **`4,326,778` bytes** / `4.13 MB`; `ADB_AUTHORIZED_COUNT=0`). *(Note: default `gradlew.bat` failed against a pre-existing unstaged edit in `android/gradle/wrapper/gradle-wrapper.properties` pointing to Gradle `9.7.1`, which is incompatible with AGP 8.x; cached Gradle `8.14.3` built cleanly.)*
