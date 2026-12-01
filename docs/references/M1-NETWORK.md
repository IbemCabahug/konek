# M1 protocol model — implementation notes

Source IDs refer to INDEX.md. These are proposed bounded educational semantics, not full conformance claims. Check standard sections and errata before final implementation. Tests in ../../validation/SCENARIOS.md are independent expected results.

| ID | Rule | Source | Cases |
|---|---|---|---|
| N01 | Validate IPv4 octets and contiguous masks; prefix /0–/32 math. Use ordinary /24 and /30 labs; explicitly decide /31,/32 device rules later. Avoid JS signed-bit pitfalls. | NET-02/05 | S01,S03,S11 |
| N02 | A host determines on-link destination from its own mask. Off-link uses configured reachable gateway. No route means failure even if graph is connected. | NET-02 §3.3.1 | S03,S05,S06 |
| N03 | ARP resolves the selected next-hop IPv4 to MAC on local broadcast domain. Broadcast request, appropriate peer reply, cache with bounded aging, pending queue and failure timeout. Router does not relay ordinary ARP broadcast between LANs. | NET-01 | S01,S02,S05 |
| N04 | L2 switch learns source MAC on ingress; forwards known unicast to eligible destination port, floods broadcast/unknown unicast except ingress, filters same-port egress. Aging; bounded loops. | NET-06 (exact section pending) | S01,S07,S12 |
| N05 | Link must exist and interfaces be enabled/operational; a cable alone does not imply usable L3. Keep admin and operational states separate. | NET-07, CLI-01 | S04,S08 |
| N06 | Router considers local delivery vs forwarding; select longest matching prefix of usable routes; connected routes depend on active interfaces. Resolve next hop, decrement TTL per routed hop, replace L2 headers. No shortest path graph substitute. | NET-04 §§5.2,5.3.1; NET-05 | S05,S06,S09,S10 |
| N07 | Echo reply follows independent return path. Match identifier/sequence; no route or TTL exhaustion may produce ICMP error where appropriate, or timeout if return path absent. Never treat request receipt as success. | NET-03, NET-04 | S01,S06,S10 |
| N08 | Deterministic virtual clock; same topology, input and seed yields same ordered events. Pause must not advance simulation time. Cap event count/cache/history, reject L2 cycles clearly until STP. | Project abstraction | S12,S13 |
| N09 | Invalid commands/config/imports do not change live state. GUI and CLI update same state; trace is derived from actual engine events. | Project requirement | S11,S14 |

Trace should include stable ID, virtual time, device/interface, protocol, action, correlation and reason. A packet inspector displays actual fields modeled; unmodeled fields labeled unavailable. UI error hints are separate from simulated protocol outcomes. Default ping count/time can be app policy; do not imply exact IOS/Windows timing. Do not add packet-level real socket IO, full byte serialization, or heavy event bus. Existing upstream API is unknown until audited; adapt to it rather than impose a second engine or schema.
