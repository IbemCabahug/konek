# KONEK 2.0 Explorer Implementation Plan

**Execution status · 30 December 2026** — T1–T6 implemented on `2026-12-30-konek-explorer`. T7 browser, build, compatibility and APK verification passed. Physical Android checks remain open. T8 requires an educator and consenting learners. [Evidence and pending checks](../../TEST_REPORT.md)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Let a first-time learner build, test, explain and independently repair a small network in five offline missions, then assess what they can still do a week later.

**Architecture:** Give Explorer its own small React screen, lesson state and local progress store. Reuse Konek's network engine, real ping results, wire events and existing topology builders. Keep standard workspaces and the 28-lab curriculum independently usable.

**Tech Stack:** React 18, strict TypeScript, IndexedDB, Vite, Vitest in Node, Capacitor Android. Use Node 24, JDK 21 and Android SDK 36 for the Android build.

**Spec:** [Learning from the first cable](../specs/2026-12-30-konek-explorer-design.md) · [Pilot script and scorecard](../../KONEK-EXPLORER-PILOT.md)

## Global Constraints

- Android APK, offline from first launch. No account, cloud service, network call, ad, analytics SDK or new runtime dependency for the pilot.
- Keep all 28 course labs, progress keys, existing ranks, saved projects, custom labs, tickets and JSON schema v1 compatible. Explorer is optional and counted separately.
- Use the existing simulator for every outcome. Show a ping as a test message. Never imply that a file was sent or internet access was proven.
- Use 48 CSS px minimum action targets, a non-drag alternative, text alongside icons, visible focus and reduced motion. Support portrait and landscape.
- Store only local mission progress and review dates. No child names, identifiers, voice, free text, packet logs or exported learner records.

## Review Focus

1. A successful reply from the wrong recipient must teach the addressing mistake and keep the goal open (T5).
2. An edit, replay, double tap or late callback must never validate an earlier network (T1–T3).
3. A learner who asked for the solution cannot earn independent credit by immediately reopening the same case (T4).
4. Unavailable storage or a shared phone must leave the original learner's record and existing labs intact (T4).
5. Reading assistance, keyboard navigation, zoom and reduced motion must allow the same decisions and credit as touch (T3, T7).

---

## Delivery sequence

| Milestone | Scope | Exit decision |
| --- | --- | --- |
| First playable build | T1–T3, D01 from Home to an independent retry | Show an educator the disconnected and working trips on a phone. Fix confusing controls before duplicating the flow. |
| Pilot candidate | T4–T7, five missions, review, compatibility and offline checks | Run the device checklist. A broken save, incorrect score or dead end blocks the candidate. |
| Learner pilot | T8, two sessions separated by at least seven days | Use the scorecard to expand, revise or pause. Publish counts including assistance and missed follow-ups. |
| Expansion | E1–E4 below | Plan and release one subsystem at a time, informed by the pilot. |

Use one implementer by default. T1 → T2 → T3 is the first end-to-end change. T4 and T5 both depend on T3. Finish both before T7. T6 can ship separately. Review each task's diff and stage only the named files for its local commit. Leave unrelated working-tree files alone.

**Baseline before T1.** Record `git status --short`, `git rev-parse --short HEAD`, `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run test:fixtures` and `npm.cmd run build`. The reference is `2c7d905`. Record existing failures separately. Read [the student walkthrough](../../KONEK-STUDENT-REFLECTION.md) for observed examples, not a human learning baseline.

## File map

| Boundary | Owner and responsibility |
| --- | --- |
| `src/discovery/` (new) | Mission definitions, simulator adapter, lesson transitions, explanations and evidence rules. No React or browser persistence. |
| `src/app/explorer/` (new) | Accessible board, mission screens, replay and progress view. One temporary network per attempt. |
| `src/app/App.tsx`, `src/app/HomeView.tsx` | Enter and leave Explorer, hand off to the existing B01 entry point. |
| `src/storage/discovery.ts` (new) | Local progress only. Keep `src/storage/db.ts` and project restore formats unchanged. |
| `src/labs/`, `src/app/WorkspaceView.tsx`, `src/app/InspectorPanel.tsx` | Existing course copy and DHCP guidance only. Keep Explorer IDs out of `ALL_LABS`, `COURSE_MODULES`, `AppMode` and `labProgressKey`. |
| `tests/`, `docs/` | Engine and reducer tests, static UI tests, real interaction checks and pilot observations. |

## T1 · Make the first experiment real

**Create** `src/discovery/scenes.ts`, `src/discovery/probe.ts`. **Test** `tests/discovery-scenes.test.ts`.

**Consumes** `buildBaseTopology('DIRECT_PAIR')`, `createDevice`, `Network.connect/disconnect`, `sendSimplePdu`, `WireTransfer`, `TraceEvent` and `PduResult` from the existing labs and engine. Follow `tests/pdu-animation.test.ts`.

**Produces** `MissionId = 'D01' | 'D02' | 'D03' | 'D04' | 'D05'`, `CaseId = 'guided' | 'a' | 'b' | 'review'`, `buildScene(id: MissionId, variant: CaseId): Scene`, `editScene(scene: Scene, edit: CableEdit): boolean`, `probe(scene: Scene, from: string, to: string): Trip`. Scene holds the network, display names by device ID, allowed cable ends, required source/target pairs and a numeric revision. CableEdit is a connect or disconnect with two endpoint IDs. Trip contains from, to, revision, result, transfers and events.

- [x] Write a test for a fresh guided D01. Assert `probe(s,'PC1','PC2').result.ok` is false, connect the two eth0 ports, expect true, verify outgoing and returning ICMP transfers, unplug and expect false again. Assert a second scene starts disconnected. Reject self-links and occupied ports without changing revision.
- [x] Run `npm.cmd test -- tests/discovery-scenes.test.ts`. Expect a missing discovery module.
- [x] Build D01 with PC1 and PC2 at 192.168.1.1 and .2 on /24. Supply a third PC at .3 for the three challenge layouts in the spec. Use IDs internally. Do not rename the existing B01 devices. Restrict edits to scene endpoints, choosing free compatible ports. Increment revision only on successful edits. Reject unimplemented mission IDs until T5.
- [x] Capture only this probe's events and transfers. Use an isolated Explorer network, set up capture before sending, handle synchronous failure, advance its virtual clock by at most 5,000 ms, then restore hooks in a finally block. Fail closed on no callback or simulation limit. Display replay from the captured trip. Never run a second probe for playback.
- [x] Add tests for an immediate failure, a warm cache without a second ARP exchange, unchanged revision on replay and no capture retained across probes. Rerun the T1 command plus `tests/pdu-animation.test.ts`. Expect both suites green.
- [x] Commit the T1 files with `feat(explorer): simulate the first cable experiment`.

## T2 · Teach through prediction, observation and a second attempt

**Create** `src/discovery/missions.ts`, `src/discovery/lesson.ts`, `src/discovery/feedback.ts`. **Test** `tests/discovery-lesson.test.ts`.

**Consumes** Scene, Trip, CaseId and MissionId from T1. **Produces** `missionFor(id: MissionId): Mission`, `begin(id: MissionId, variant: CaseId): Attempt`, `advance(state: Attempt, action: LessonAction): Attempt`, `explainTrip(scene: Scene, trip: Trip): Feedback`. Mission defines prompts, choices with stable IDs, required ordered observations per case, two clues, demonstration and bridge. Feedback holds observation, possible cause, next test and optional technical detail.

- [x] Write table tests for Yes, No and Unsure. All three must reach Experiment. A disconnected test alone cannot finish D01. A new reply after connecting permits Explain. A wrong explanation gives a reason and a retry. A correct explanation opens a different case. Run `npm.cmd test -- tests/discovery-lesson.test.ts` and confirm the missing module.
- [x] Implement the six stages from the spec using a pure reducer. Track mission, case, attempt number, active stage, prediction, revision, ordered observations, assistance and first explanation outcome. Actions are predict, edit, observe, explain, hint, reveal, retry and apply. Ignore unexpected stage changes, repeated event IDs and mismatched attempt/revision. An edit preserves required historical comparisons but invalidates any current success.
- [x] Add D01 copy from the spec. On a missing link use the known port state. If the cause is uncertain, say “No reply yet. Which connection could we check?” Never parse English banner strings for scoring. Give one clue about what to inspect, a second about where, then a clearly labeled demonstration. Keep technical detail available on request.
- [x] Test that replay cannot advance progress, failed observations cannot masquerade as repairs, and a stale success after an edit or retry cannot unlock Explain. Rerun the T2 command and expect green.
- [x] Commit with `feat(explorer): guide prediction and evidence-based retries`.

## T3 · Ship a playable D01 on a phone

**Create** `src/app/explorer/ExplorerView.tsx`, `ExplorerBoard.tsx`, `TripPlayer.tsx`, `explorer.css` in that directory. **Modify** `src/app/App.tsx`, `src/app/HomeView.tsx`. **Test** `tests/explorer-view.test.tsx`.

**Consumes** T1 and T2. **Produces** `ExplorerView({ onHome, onStartB01 }: { onHome: () => void, onStartB01: () => void })` and an optional `onExplore?: () => void` HomeView prop. ExplorerBoard renders the scene and emits CableEdit and test requests. TripPlayer accepts `{ trip: Trip, reducedMotion: boolean }`.

- [x] Use `renderToStaticMarkup` as in `tests/lesson-experience.test.tsx`. Assert Discover has named devices, no answer key or terminal, accessible actions and no required dragging. Assert the disconnected state offers repair, and the reply state offers explanation. Run `npm.cmd test -- tests/explorer-view.test.tsx` and confirm the missing view.
- [x] Add **New to networks? Explore** near the top of Home. Keep **Start First Lab (B01)** and the current course prompt reachable. Use a separate App view state and call existing `openLab('B01')` on handoff. Home must discard the temporary network, clear timers and restore focus. Guest mode in T4 must warn before opening a regular saved lab.
- [x] Render a simple labeled board with tap-to-pick endpoints, list buttons, **Connect**, **Unplug** and **Send a test**. Use local assets, one primary action per stage and the spec's feedback. Replay the recorded transfer sequence with Previous, Next and Replay. Skip motion on request. Distinguish address lookup, request, reply and no reply. Cancel scheduled playback on edit, Home or retry.
- [x] Rerun T3 and T1–T2 suites. In a browser, complete D01 by touch and keyboard, double-tap Send, then exit during replay. Verify one result, no late navigation and unchanged course count. Static markup alone cannot verify these interactions.
- [x] Commit with `feat(explorer): offer an accessible first mission from home`.

## T4 · Track independent work without confusing it with completion

**Create** `src/discovery/progress.ts`, `src/storage/discovery.ts`, `src/app/explorer/SkillMap.tsx`. **Modify** `src/app/explorer/ExplorerView.tsx`, `src/discovery/lesson.ts`, `src/discovery/scenes.ts`. **Test** `tests/discovery-progress.test.ts`, `tests/explorer-view.test.tsx`.

**Consumes** completed Attempt evidence from T2. **Produces** `recordAttempt(previous: SkillRecord | undefined, attempt: Attempt, nowMs: number): SkillRecord`, `nextCase(record: SkillRecord, nowMs: number): CaseId`, `readSkills(): Promise<SkillRecord[]>`, `writeSkill(record: SkillRecord): Promise<void>`. Record contains mission ID, content version, four optional milestone timestamps, assisted case IDs and last case. No answer history.

- [x] Test a guided pass, missed first explanation, hint, reveal, independent pass, clock rollback, one millisecond before seven days and exactly seven days. Reject instant Retained, preserve highest evidence and keep access support neutral. Run `npm.cmd test -- tests/discovery-progress.test.ts` and confirm red.
- [x] Implement the spec's milestone rules. Require Understood before Applied. Save assistance immediately before showing a clue or answer. Block that exact case for independent credit after restart. Choose the other fresh case. Extend `buildScene` and `begin` with a final `variation = 0` argument. If both cases were assisted, increment the variation, change the required pair or fault and use a distinct case key. Store the current variation and assistance flags. Use a new decision for assisted delayed reviews too. Keep all guided lessons available.
- [x] Store one record per mission in a separate IndexedDB database `konek-discovery`, version 1, store `skills`, key `missionId`. Merge timestamps and assistance in a single read/write transaction. Validate records before use. Keep unsupported newer versions untouched. Fall back to memory with a visible “Progress is temporary” message on failure. Guest sessions never read or write saved skills and clear memory on exit.
- [x] Show **On this device** and **Guest practice** before starting. Show earned evidence, next practice and due reviews without a timer. Explain that B01 uses regular course storage and allow guest learners to return instead. Keep skill status separate from course rank.
- [x] Rerun T4 and T3. Test denied storage, failed writes, malformed records, assisted case reopening and a guest-to-owner switch. Use a real browser for reload, multi-tab writes and guest isolation. Confirm no access to the regular database from the discovery repository.
- [x] Commit with `feat(explorer): separate guided progress from independent evidence`.

## T5 · Extend the same flow to D02–D05

**Modify** `src/discovery/scenes.ts`, `missions.ts`, `lesson.ts`, `feedback.ts` in that directory and `src/app/explorer/ExplorerBoard.tsx`, `ExplorerView.tsx`, `SkillMap.tsx` in the explorer directory. **Test** `tests/discovery-missions.test.ts`, `tests/explorer-view.test.tsx`.

**Consumes** T1–T4. **Produces** `evaluateGoal(scene: Scene, trips: readonly Trip[]): { passed: boolean, missing: string[] }` and all five playable missions.

- [x] Write one failing case per row below. Run `npm.cmd test -- tests/discovery-missions.test.ts`. Expect unsupported missions. Implement and rerun one row at a time, including guided, A, B and review cases.

| Case | Setup and interaction | Required assertion |
| --- | --- | --- |
| D02 | Use base A, add H3 on p3 at .30. Pair recipient cards with full IPv4 addresses. Probe the selected device. | A successful H1→H3 reply cannot satisfy a request for H2. Show which PC answered. |
| D03 | Use the three-host scene. Let the learner remove one branch, then identify the break in a changed scene. | Require failure on the intended pair and success on the control during investigation. After repair both must succeed on the latest revision. |
| D04 | Use A plus H3 and H4 at .30 and .40. Begin guided with loose cables. Offer compatible free ports automatically. | All four PCs attach to S1 and the sender reaches all three peers. Swapping free ports passes. A missing fourth connection fails. |
| D05 | Use B plus H3 on S1:p3 at 192.168.10.30/24. Preconfigure gateways. Let the learner disconnect and reconnect the router uplink. | H1→H3 works while H1→H2 fails. After repair both work and the remote trip includes R1. Mirror the control when reversing classroom roles. |

- [x] Use each spec row's practice differences. Add a second local peer on the opposite side for reversed D05. Score named target IDs, controls and topology against the current revision. Keep pre-repair evidence only for explicitly ordered investigation steps. Prevent skipped tests, answer-key hints in practice and accidental practice credit from a worked demonstration.
- [x] Test every variant with a broken case, a solved case and an unrelated change. Test address lookup versus targeted delivery. Run `npm.cmd test -- tests/discovery tests/explorer-view` and expect green. Complete D01–D05 offline without the terminal.
- [x] Commit with `feat(explorer): teach addresses, cable repair, switching and routing`.

## T5b · Keep assessment forms separate from practice

**Create** `src/discovery/pilotForms.ts`, `tests/discovery-pilot.test.ts`. **Modify** `src/app/explorer/ExplorerView.tsx`, `tests/explorer-view.test.tsx`.

**Consumes** T5's four-host switch scene and goal check. **Produces** `buildPilotForm(form: 'A' | 'B' | 'C'): Scene` using the exact pair and layout table on the pilot sheet.

- [x] Test all three forms. Each broken pair initially fails, its control succeeds and repairing the designated branch permits both trips. Assert that one reply alone never passes. Run `npm.cmd test -- tests/discovery-pilot.test.ts` and confirm the missing builder.
- [x] Enable the facilitator's form picker only in Guest practice with `VITE_EXPLORER_PILOT=1`. Hide direction cues and solution feedback until the facilitator ends the assessment. Accept either direction for each pair. Keep tests and assistance in memory. Never grant a milestone or save a record from a pilot form.
- [x] Run the T5b and Explorer view tests. Verify forms are absent in regular practice and after an unflagged build. Confirm exiting clears the selected form and attempt.
- [x] Commit with `test(explorer): isolate classroom comparison tasks`.

## T6 · Remove two points of confusion in the current course

**Modify** `src/labs/catalog.ts`, `src/labs/course.ts`, `src/app/WorkspaceView.tsx`, `src/app/InspectorPanel.tsx`. **Test** `tests/lesson-experience.test.tsx`, `tests/saved-challenge-recovery.test.ts`.

- [x] Test that toolbar directions use **Ping** and that a restored DHCP client with no current IPv4 address has a visible next step. Run `npm.cmd test -- tests/lesson-experience.test.tsx tests/saved-challenge-recovery.test.ts`. Expect the current Send copy and missing prompt to fail.
- [x] Align both toolbar layouts, device list and button references in the lessons. Keep ordinary uses of the verb “send.” Explain **Send a test** → **Ping** on the Explorer handoff. Do not rewrite user-authored labs.
- [x] In the host inspector use `dhcpClientPort` and the port's current IP to show “Ask for an address again” next to **Get DHCP address**. Use existing renewal behavior. Avoid serializing a temporary lease or silently repairing a lab.
- [x] Reopen L10 and L12, request addresses on H1/H2 and H1 respectively, verify 4/4 in both and no prompt on a static host. Rerun the T6 tests plus `tests/course-catalog.test.ts` and `tests/storage-validation.test.ts`.
- [x] Commit with `fix(learning): match ping instructions and explain lease renewal`.

## T7 · Verify the pilot build and its fallback

**Modify** `src/app/App.tsx`, `README.md`, `docs/TEST_REPORT.md`. **Test** `tests/explorer-view.test.tsx`, `tests/course-catalog.test.ts`.

- [x] Add a failing visibility test for an explicit off switch. Run `npm.cmd test -- tests/explorer-view.test.tsx tests/course-catalog.test.ts`. Wire `import.meta.env.VITE_EXPLORER === '1'` to the optional Home callback. Normal builds keep Explorer off during the pilot. Recheck both states. Document the flag and how to rebuild with it off without deleting progress.
- [x] Run the baseline commands again and compare results, then build the candidate in PowerShell with `$env:VITE_EXPLORER='1'`, `$env:VITE_EXPLORER_PILOT='1'`, `npm.cmd run build`, `npx.cmd cap sync android`, `Push-Location android`, `.\gradlew.bat assembleDebug`, `Pop-Location`. Clear both flags after verification. Inspect generated diffs before staging.
- [x] Use a disposable profile with existing 28/28 progress, one custom lab, saved project and ticket. Upgrade, complete D01, restart, open B01, import an existing project and reopen the ticket. Check old counts, IDs, saves and ranks. Repeat with the feature off. Do not overwrite a learner's data.
- [ ] On a physical Android phone in airplane mode from first launch, run all five missions, guest practice, force-close/reopen, rotation, TalkBack, large text and reduced motion. Check 320 and 360 CSS px widths and 200% zoom in browser, no clipped actions or essential drag gestures. Record build, device, failures and screenshots with sample content only. Mark unrun checks pending.
- [ ] Commit the tested flag and evidence with `test(explorer): verify offline pilot and course compatibility`. Any score, privacy, data-loss or navigation blocker keeps the flag off for distribution.

## T8 · Decide from learner evidence

**Use** [the pilot sheet](../../KONEK-EXPLORER-PILOT.md). **Create after sessions** `docs/KONEK-EXPLORER-PILOT-RESULTS.md` containing aggregate counts and decisions only.

- [ ] Have an educator rehearse the tasks with both layouts. Confirm the two forms require the same reasoning, no exposed answers and the same assistance policy. Fix flawed tasks before inviting learners.
- [ ] Once the school and families have agreed, run the two sessions using fresh guest practice. Record baseline, first attempt, support used, explanation and delayed repair separately. No recruitment or outreach is part of this plan-writing task.
- [ ] Apply the sheet's decision rules. Record counts, missing follow-ups, alternative explanations and the exact screens to revise. Repeat affected tasks on a fresh case after changes. Commit the anonymized decision with `docs(explorer): report pilot outcomes and next release decision`.

## Expansion backlog after the learner gate

These are separate releases. Write a focused implementation plan for each after reviewing the previous release's evidence. The [design](../specs/2026-12-30-konek-explorer-design.md) defines the acceptance signal for each.

| Order | Deliver next | Reuse and scope boundary |
| --- | --- | --- |
| E1 | D06–D10 and a school build | Extend `src/discovery/` with real service probes. Start from `NAT_EDGE`, `WIFI_LAN`, `SVC_WEB` and `SOHO_HYBRID`. Test lookup, reachability and web responses separately. |
| E2 | Builder, Technician, Engineer shortcuts and skill evidence | Use HomeView filters, LessonNotes and LabOverlay. Map B01–B04 first. Require an unseen task for each new Applied claim and preserve original completion counts. |
| E3 | English/Filipino, glossary, offline narration and explanation depth | Extract reviewed strings by stable ID. Reuse TripPlayer and PacketPanel. Simple, standard and technical views share one event. Move reading support earlier if the pilot warrants it. |
| E4 | Games and teacher support | Start with cable repair and packet delivery using the same scene goals. Expand by the skill list in the design. Review shared-device privacy separately before adding teacher reports. |
