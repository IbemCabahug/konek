# KONEK — Neon handoff v2 (2026-11-30)

Owner decisions remain in MASTER_PLAN.md: Android APK only; Minimal Whiteboard; Sandbox, Learning, Troubleshooting; offline, simple and accurate. This package is supplemental, not a scope change. No production application or upstream source code is included. Read this once; thereafter use targeted sections rather than all documents on every turn.

## First session reading order
1. MASTER_PLAN.md — authoritative product scope and phase gates.
2. docs/HANDOFF_STATUS.md — what ChatGPT actually completed and blockers.
3. docs/M0_EXECUTION.md and docs/RESEARCH.md — execute M0, not another feasibility essay.
4. validation/README.md, SCENARIOS.md, fixtures/ and check-fixtures.mjs — run the local checker, then adapt actual upstream tests.
5. docs/UI_SPEC.md and design/whiteboard-preview.html — approved style, disposable visual reference.
6. docs/references/INDEX.md, M1-NETWORK.md, M1-CLI.md, ANDROID.md — consult as needed. M3-M5-PROTOCOLS.md is for future milestones only.

## Resume prompt
Read START_HERE.md, MASTER_PLAN.md and docs/HANDOFF_STATUS.md. Continue KONEK rather than restart it. ChatGPT prepared documentary research, 3 topologies, 5 labs, 14 scenario contracts, 5 route vectors, a dependency-free fixture checker (29 checks passed locally), advanced protocol notes and a visual preview. These are not evidence that the NetSim engine or Android app works. Execute only M0 following docs/M0_EXECUTION.md. Inspect local hardware/toolchain and any existing work. Run `node --test validation/check-fixtures.mjs`, then obtain and pin NetSim in a separate scratch directory; audit license, dependencies, source and scripts, run upstream tests/build, and map actual API to scenario contracts. Prioritize real S01–S06 and S08–S10 verification, then remaining supported cases. Reuse existing engine/UI code only if proven suitable. Do not build another engine or introduce runtime adapters solely for these fixtures. Build the smallest disposable mobile spike with real packet results, touch, storage and bundled offline APK; ask me for phone testing or approval to install missing tooling. No emulator, backend, external AI or speculative frameworks. Do not repeat broad research; use local references and targeted verification. Record real results, exact upstream SHA, commands, exit codes, measured performance, limitations, and one recommended architecture. Stop for my approval at M0 gate before M1. Do not change approved scope, create/push a remote or install software without approval. Keep master plan intact; update concise status/evidence only. Never claim a passed test unless executed.

## Status
See docs/HANDOFF_STATUS.md. No M0 completion claim. Extract to a new directory or compare before merging with existing repository; do not overwrite local work. The preview HTML is optional and must not be shipped as a working simulator. No user account, remote repo or system configuration was changed.
