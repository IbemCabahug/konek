# KONEK — Resume handoff for Neon

**Prepared:** 2026-11-30 | **Baseline:** KONEK_NEON_HANDOFF_V2 | **Next engineering milestone:** M0 only

## 1. Mission and authority

Continue KONEK, an accurate, lightweight Android networking simulator for students who have limited hardware. Do not restart planning. `MASTER_PLAN.md` is the authoritative product specification; this handoff is a concise resume checkpoint, not a replacement or a new architecture decision.

Owner-approved scope: KONEK; Minimal Whiteboard; Android APK only for distribution (internal browser testing is allowed); offline from first installed launch; free core; Sandbox, Learning and Troubleshooting using the same engine. Retain all approved future features, including virtual CLI, topology editor, packet inspection, persistence, switching, routing, services, IPv6 and learning tools, staged by milestone. No fake packet results, proprietary firmware, mandatory backend or runtime AI. Keep the code simple, fast, readable and low-resource. Do not ship the preview as the simulator. No new production framework or engine until reuse is evaluated.

## 2. What already exists (do not redo)

- Master plan, competitor/feasibility research, 67 numbered references in the master plan, M0 execution checklist, network and CLI notes, Android notes and advanced M3–M5 protocol notes.
- Original Minimal Whiteboard HTML preview and UI specification; preview is visual only.
- Three base topologies, five labs, 14 scenario contracts and five routing test vectors in JSON; dependency-free Node fixture checker.
- Historical fixture report: 29 passed, 0 failed, as recorded in `validation/FIXTURE_TEST_RESULTS.txt`. ChatGPT reran the checker on the supplied V2 baseline on 2026-11-30: 29 passed, 0 failed. The ZIP integrity check and byte comparison of all 20 original files also passed. These are handoff-data checks, NOT upstream engine, APK or physical-device tests.
- Public NetSim documentation and MIT license were inspected in earlier research. Upstream code retrieval failed in ChatGPT's environment. No pinned source commit, upstream test/build run, audited adoption, Android proof of concept, or production application has been established by that work.
- The owner reports extracting the V2 package and separately downloading the HTML preview, advanced protocol notes and fixture report. These are already included in V2; preserve one canonical copy of each. Local Windows workspace contents have not been inspected by ChatGPT.

## 3. Workspace arrangement checkpoint

- Workspace root: `C:\antigravity-proj\konek` (Windows; checked 2026-11-30).
- All 20 V2 originals were already at the section 6 paths and matched their SHA-256 hashes. This handoff is at the root. No ZIP or wrapper folder was present; no canonical files needed moving.
- Removed four root copies after byte-for-byte comparison: `KONEK_MASTER_PLAN.md`, `whiteboard-preview.html`, `M3-M5-PROTOCOLS.md`, and `FIXTURE_TEST_RESULTS.txt`. The canonical copies, including the historical report, were kept unchanged.
- No missing V2 files, conflicting versions, or unresolved required local file references found. Planned documents such as `docs/TEST_REPORT.md` and `docs/DECISIONS.md` are not baseline omissions. External references were not rechecked.
- Preserved the existing `first_prompt.txt` unchanged. No project source or Git repository was found; Git history was unavailable to check for other local changes. No V2 original was modified.
- Local fixture run: Node.js `v24.19.0`, `node --test validation/check-fixtures.mjs`, exit `0`: 29 passed, 0 failed, 0 skipped or cancelled. This validates handoff data only, not the engine, APK, or physical Android behavior.
- Ready to start M0; no organization blockers. Neon: open `docs/M0_EXECUTION.md` and start with its local PC/toolchain inventory. Confirm the phone details and availability, then retrieve and pin NetSim in a separate scratch directory for the source and license audit. Upstream availability, engine results, and Android tooling/device feasibility remain unverified. Stop at the M0 gate for owner approval.

## 4. Reading order and token efficiency

1. Read this handoff and `MASTER_PLAN.md` once at session start. Read `START_HERE.md` for the existing resume guide.
2. Use `docs/HANDOFF_STATUS.md`, `docs/M0_EXECUTION.md`, and relevant parts of `docs/RESEARCH.md` for M0.
3. Consult `validation/README.md`, `validation/SCENARIOS.md`, and the specific fixture needed for the current test. Run `node --test validation/check-fixtures.mjs` from root.
4. Consult `docs/UI_SPEC.md`, `design/whiteboard-preview.html` and `docs/references/ANDROID.md` for the mobile spike. Consult `INDEX.md`, `M1-NETWORK.md` and `M1-CLI.md` as needed. Advanced notes are for M3–M5, not today's implementation scope.
5. Use the local source catalog before targeted web lookups. Verify exact standard sections, updates and licenses when implementing. Cache concise original notes or permitted documents only when needed. Do not mirror entire sites or repeat broad research. Keep one evidence report and one decision log when actual evidence exists; do not regenerate the plan on every session.

## 5. Next engineering actions — M0 only

1. Check the actual workspace and organization checkpoint; preserve existing user work. Re-run the fixture checker and record command, counts and exit code. If Node is absent, record the blocker instead of installing software without approval.
2. Inspect available PC resources and installed Node/npm/Git/JDK/Android tools; obtain phone model, Android version and RAM when needed. Do not use an emulator. Ask before installing missing tooling, modifying system settings, or creating/pushing a remote.
3. Retrieve `https://github.com/michael-borck/netsim` into an isolated scratch location; record exact commit SHA. Inspect source, license, assets, dependencies, lockfile and lifecycle scripts before running installation or build scripts. Run upstream tests and build if safe and available. Record real exit codes, test counts and limitations.
4. Map real engine APIs to the acceptance scenarios; prioritize S01–S06 and S08–S10 per the existing guide. Validate successful and failed packet paths, ARP, routing and configuration state. Unsupported behavior is a gap, not a pass. Do not add a production adapter merely for the handoff fixtures.
5. Select the simplest viable architecture based on evidence. TypeScript/React/Vite/Capacitor with audited NetSim reuse is the first candidate, not a final mandate. Check existing renderer/terminal before adding dependencies. Do not build a second engine without evidence that reuse fails.
6. Build only the smallest disposable M0 mobile spike: actual packet success/failure, touch canvas, basic CLI, local persistence and bundled offline APK. Test on the owner's physical phone with permission/assistance; record device, build, method and measured performance. A browser preview does not pass the Android gate.
7. Produce concise `docs/TEST_REPORT.md` and `docs/DECISIONS.md` when results exist, recording sources, commands, outcomes, upstream SHA, license obligations, known gaps, measurements and one architecture recommendation. If a gate cannot be executed, report it as pending/blocked. Stop at M0 for owner approval before M1. Do not proceed to M3–M5 merely because notes exist.

## 6. Canonical V2 baseline — 20 files

The separately downloaded preview, M3–M5 notes and fixture log are already part of V2. The intended root also contains this new `NEON_HANDOFF.md` (21 files total for the clean documentation baseline, not counting legitimate existing project files). Paths are relative to the KONEK workspace. If using an extracted wrapper folder, merge its contents into the intended root only after inspecting conflicts. Never overwrite a differing file automatically.

SHA-256 below identifies the exact supplied V2 copies. A mismatch may be a legitimate local edit; preserve it, investigate and report rather than automatically replacing it. The handoff itself is not hashed because the organization agent will update section 3.

| Relative path | SHA-256 of supplied V2 |
|---|---|
| `MASTER_PLAN.md` | `cbdbc0d17fa9790c30efbe081e9b144dbdb6c52cc4312715fd584a810deea30c` |
| `START_HERE.md` | `3c2037e73debec9845e3165ce5a098d2fd0f87b6df8f5fbdd29ce272d1d91a0c` |
| `design/whiteboard-preview.html` | `15693f5197bb2baaa5ba4b6c2223671d8715e91ef73b138a898218ce2df1c8bd` |
| `docs/HANDOFF_STATUS.md` | `3fda985fc98e1bc9f269061f4267700771f174ee3740d40015794a308a87f602` |
| `docs/M0_EXECUTION.md` | `b574baec76bb674167ecc48381ad9e2e5a2eff37666d01c11e1239e9ef767bfe` |
| `docs/RESEARCH.md` | `ee75fa29a309c1b65a41ad5d1bfa1bd033d6b257c773fa147163ec8b5049f5f8` |
| `docs/UI_SPEC.md` | `7f5ea9568748223aafefad1faefabb97d24d9cbe634c820cec0986cc649eb959` |
| `docs/references/ANDROID.md` | `ae635cf91417d251ea6fef40439a9fd5f4f3fc5501e21f578fefddc3adcd4601` |
| `docs/references/INDEX.md` | `d6304a8e57691cd0b008ef7f57f9b8f14f8814be789b4867b7c0f5f7ca233222` |
| `docs/references/M1-CLI.md` | `48575fac2b0e8d1d524aa610fa03c4e63edac925c1833402dfe6bf81b35cc622` |
| `docs/references/M1-NETWORK.md` | `ea7b43a04bebfc166d8956e8a0db36f7cba06b24c20a8b396148e01d51a13115` |
| `docs/references/M3-M5-PROTOCOLS.md` | `f7c09c54a9f83d1922119176bce5d3d772f60d00019adb052bb566b3043f0da1` |
| `validation/FIXTURE_TEST_RESULTS.txt` | `26428bf1b9f49af94f22fff04b1634ee99795c593c612b7c61b65b9ae64f633d` |
| `validation/README.md` | `8be09507a3bf1c40d9e98c5b545ccd5bcda4b1c1d9029375b68c5ad11c416efd` |
| `validation/SCENARIOS.md` | `afb1bf7d5eb3c6f19b17d927b3e4ed92769832507a8b47e780f693515b62d787` |
| `validation/check-fixtures.mjs` | `1411691c89d49858d41a37d7cc78b5e04ec0ff8258a98a05d98b1689fd0b893a` |
| `validation/fixtures/labs.json` | `4f17ebe93ed3b8fb29cb88a8c9f1a4fa9065e0d53881e9c99decbffcba43a9a2` |
| `validation/fixtures/route-vectors.json` | `878a06c5070decf3e448ce268b5b2cd24f6b72fedaf5fc737eed11139864e028` |
| `validation/fixtures/scenarios.json` | `2daa68d46464c8df3e382d78e2b1082ca8f1b1a68e11c334b9beb2faf5b8f072` |
| `validation/fixtures/topologies.json` | `fa6d2af87a3010f889514d74a3bd0c3d49d42e5b15724e7c9828f5f27658a76e` |

## 7. Short continuation prompt

Read `NEON_HANDOFF.md` and `MASTER_PLAN.md`. Continue the existing KONEK project, using the organized local references and fixtures. Do not restart research or generate another master plan. Execute M0 only using `docs/M0_EXECUTION.md`. Validate actual upstream code, test results, licensing and the smallest offline Android proof of concept, recording evidence and blockers. Preserve the approved scope, keep dependencies and complexity minimal, and stop for my approval before M1. Use targeted file reads and searches; never fabricate test results.
