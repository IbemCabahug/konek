# KONEK 2.0 · Learning from the first cable

**Decision proposed for the first release** — Build five short, playable Explorer missions before expanding the course. A learner should be able to connect two devices, explain what a reply proves, and fix a different broken connection with the instructions put away.

[Implementation plan](../plans/2026-12-30-konek-explorer.md) · [Walkthrough evidence](../../KONEK-STUDENT-REFLECTION.md) · [Existing product scope](../../../MASTER_PLAN.md)

## Who we design for

Start with a reader who can tap pictures and follow a short sentence but has never configured a network. Offer a read-aloud option through the facilitator during the pilot. Test younger learners who need reading support separately from independent readers. Success with one group does not establish accessibility for the other. No age question or entry quiz.

Offer four starting points. Explorer opens Discovery. Builder opens guided labs starting with B01. Technician opens the troubleshooting filter and practice tickets. Engineer opens the office projects and free design practice. These are navigation choices, never locked levels or job qualifications. Ship Explorer beside the existing course first. Add the other named shortcuts after the pilot.

## Product constraints

- Android APK, offline from first launch. No account, cloud service, network call, ad, analytics SDK or new runtime dependency for the pilot.
- Keep all 28 course labs, progress keys, existing ranks, saved projects, custom labs, tickets and JSON schema v1 compatible. Explorer is optional and counted separately.
- Use the existing simulator for every outcome. Show a ping as a test message. Never imply that a file was sent or internet access was proven.
- Use 48 CSS px minimum action targets, a non-drag alternative, text alongside icons, visible focus and reduced motion. Support portrait and landscape.
- Store only local mission progress and review dates. No child names, identifiers, voice, free text, packet logs or exported learner records.

## What the first five minutes should feel like

| Screen | What a child sees | What Konek does |
| --- | --- | --- |
| Discover | “Mia wants to check if Carlo's computer can answer.” Two computers, one loose cable. | Set the addresses quietly. Offer a picture and an equivalent device list. |
| Predict | “Can Carlo answer while the cable is loose?” **Yes · No · I'm not sure** | Accept every choice. Keep the guessed result out of the score. |
| Experiment | **Send a test** | Try the disconnected pair. Report the real outcome. |
| Observe | “No reply. Look at the gap between the computers.” **Connect · Send a test** | Wait for the learner to join the ends, then run the test again. Step through the trip and reply. |
| Explain | “What did we find out?” **Carlo's computer answered · We opened a website · Both computers have the same address** | Explain why each choice fits or does not. Introduce the word *ping*. Allow a retry. |
| Apply | “Help these two computers talk.” Changed positions and names, no highlighted answer. | Check the connection and a fresh reply. Offer clues on request. Invite the learner to explain the repair aloud. |

The first four screens can repeat as often as needed. Show one question or action at a time. A wrong guess earns a comparison with what happened. For example, “You thought it might work. We got no reply. What could we connect?” Give **Try again**, **Hint**, **Show me** and **Home** predictable locations. A learner can leave or ask for help at every stage. Avoid timers, lost points, streaks and public rankings.

## Mission contracts

Each mission has a guided case, two immediate practice variants and a distinct delayed review. Change the decision, device, direction or fault, beyond changing names and colors. A working control is a connection that should stay working after a repair.

| ID and idea | Guided experiment and observed evidence | Practice A / practice B / later review | Bridge |
| --- | --- | --- | --- |
| D01 · A reply | Test two pre-addressed PCs before and after connecting them. Distinguish a reply from internet access. | Choose the correct pair among three / reverse the sender and change the spare device / connect a named pair in a different layout. | B01 |
| D02 · An address | Choose between two numbered recipients on one switch. A reply from the wrong PC is a successful trip to the wrong person. Match a full address to the intended recipient. | Change the target / change both address cards / pick the correct recipient on another local network with new numbers. | B01, B03 |
| D03 · A broken cable | Start with success. Unplug one branch. Compare a failed test and a working one, repair only the broken branch, repeat both tests. | Break the other branch / move the sender to the opposite side / find the missing branch among four PCs. | L01, L05 |
| D04 · A switch | Join four classmates through one switch. Compare the first address lookup with the trip to one recipient. A switch can send a question out several ports. | Add the fourth PC to a partly wired room / repair two missing links / build the four-PC room from loose cables. Accept any free compatible port. | L01 |
| D05 · A router | Keep a local trip working. Disconnect the path between two classrooms. Restore it through the router and compare both trips. | Break the far-side router link / reverse the classrooms and move the fault / choose the router path while leaving a working local pair alone. | B02, L03 |

Do not require reading an IP prefix, typing commands, dragging a cable precisely or recognizing color to finish these missions. Reveal the technical term after its everyday example. End with **Try B01** and **Keep exploring**. Demonstrate which settings the app supplied before asking learners to enter them in B01.

## What progress means

| Learner-facing milestone | Evidence required |
| --- | --- |
| Discovered | Ran the guided experiments and observed the intended comparisons. |
| Understood | Selected the correct reason after observing, with retries allowed. This measures recognition. Ask for an explanation in the learner's own words in the pilot. |
| Applied | Reached the goal on a different case, kept working controls intact and chose a correct reason on the first explanation attempt, with no instructional hint or reveal in that case. |
| Retained | Met the same independent criteria on a fresh review at least seven days after Applied. |

Guided completion unlocks practice immediately. Help never erases credit. Reading a prompt aloud, changing language, enlarging text or using the device list is access support. A clue, highlighted fix or demonstration marks that case assisted. After assisted practice, offer a different case for independent credit. A repeat of a revealed case counts as practice. No penalty for an overdue review. A learner can always revisit a lower stage.

Treat local progress as belonging to this device. For shared classroom phones, provide **Guest practice** with no saved progress, separate from the owner's record. Explain the choice on entry. Classroom follow-up uses an adult's observation sheet. Do not infer which child used a device.

## Expansion decisions

| Release | Deliverable and dependency | Acceptance signal |
| --- | --- | --- |
| Pilot | D01–D05, simple trip playback, offline hints, local milestones and guest mode. | The technical and learner gates in the plan pass. |
| Discovery completion | D06 local versus simulated external reachability, D07 Wi-Fi versus address assignment, D08 packet journey, D09 names versus addresses, D10 build a school. | D06 preserves local access during an external outage. D07 shows joining before address assignment. D08 shows a real trace. D09 compares a lookup with a direct address. D10 checks a local pair and a remote site by name. |
| Course bridge | Four journeys, a skill view and independent variants across the existing 28 labs. Start with B01–B04 and expand module by module. | Old completions remain. Each new skill claim has its own assessed case. An existing 28/28 save gains no automatic independent credit. |
| Language and access | English and Filipino content packs, tap-to-define glossary, optional offline narration, and three explanation depths. | A fluent reviewer and learners check both languages. Offline text works without audio. Changing language or motion never changes a grade. |
| Practice and teacher tools | Reuse missions for delivery, cable repair, classroom building, address matching, subnet grouping, firewall decisions, website repair, mixed faults, school design and explain-back. Start with cable repair and delivery. | Each activity maps to a skill and a new challenge. Give teachers local, anonymous skill totals only after a separate privacy and shared-device review. No student rankings. |

Bring language or narration work forward if reading, rather than the networking task, prevents pilot participation. The suggested companion “Kiko” is an optional presentation for authored help. Test the explanations before investing in a character or voice.
