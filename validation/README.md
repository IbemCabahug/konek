# Validation fixtures — reusable inputs, not a second engine

`fixtures/topologies.json` contains A (one LAN), B (two LANs, one router), C (two routers and transit network), with explicit ports, coordinates, addresses, MACs and routes. `labs.json` contains five original lessons (3 Learning, 2 Troubleshooting). `scenarios.json` encodes the 14 expected cases from SCENARIOS.md; cases with empty actions (S07, S09, S11–S14) are manual/engine-specific contracts, not executable cases. `route-vectors.json` contains five pure longest-prefix checks. The last vector uses the all-ones address solely as numeric route lookup, not as a forwarding expectation.

These are neutral validation fixtures, not KONEK's final project format or NetSim's API. Once the source is inspected, translate them into actual upstream APIs using a small test-local helper or equivalent native test builders; avoid creating a persistent adapter layer or another schema in the app solely for these fixtures. If existing upstream types are sufficient, use them. `initialChanges` apply to a fresh copy of a base topology. `null` address/prefix means unconfigured. An action `ping` resolves the destination device's address at that moment; IDs are not real hostnames. All checks must execute against real engine state/trace. A cold ARP check uses a fresh isolated probe with empty dynamic caches (do not clear the learner's state silently). `interfaceUp` requires operational state as well as admin state. `linkPresent` identifies endpoints, not a cosmetic line. No test is passed from a typed command string.

## Run the local checks
From the package root, Node 20+:

```powershell
node --test validation/check-fixtures.mjs
```

No npm install or external dependency required. The checker verifies fixture structure, IDs, MAC/IP uniqueness for these fixtures, endpoint references, configuration mutations, route next-hop subnet consistency, lab references and independent numeric route selection. It does NOT implement networking, execute NetSim, verify actual grading, or prove Android behavior. Its validation rules are fixture-specific, not a universal rule that all real network configurations must satisfy. Keep it outside application runtime. The recorded output in FIXTURE_TEST_RESULTS.txt was generated in Node v22.16.0; 29 passed. The five route vectors assume all routes usable. For real engine acceptance, add native tests for unusable routes, administrative state, ARP, ICMP request/reply, TTL, VLAN and persistence as applicable.

## Integration order
1. Execute the M0 upstream audit. Map actual modules and APIs. Run existing upstream tests untouched.
2. Run the fixture checker to establish clean data. It should take seconds on a Windows PC.
3. Implement actual engine tests for S01–S06, then S07–S14 as supported. Preserve explicit gaps and don't change expected outcomes to hide bugs. Capture exit codes, traces and source paths.
4. After engine selection approval, use only the five approved labs in the MVP; add check types only when needed. Use the same simulation engine in all modes.
5. Later M3–M5 tests derive from docs/references/M3-M5-PROTOCOLS.md; do not implement those now.
