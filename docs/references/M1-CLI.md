# Initial command behavior contract

Use CLI-01 and CLI-02–04 from INDEX.md. Verify exact chosen platform version and grammar before expanding. This is a limited educational dialect, not a real shell or IOS binary. M1 can test headless commands; M2 exposes UI. Preserve actual upstream Linux dialect only if labeled and useful. Do not parse by substring or execute terminal text.

| Mode | Command | Expected effect |
|---|---|---|
| PC | ipconfig | Read simulated interfaces, IP/prefix, default gateway |
| PC | ping <IPv4> | Start actual simulated echo probe |
| PC | arp -a | Display current simulated ARP entries |
| PC | help | List supported commands |
| Router/switch user EXEC | enable | Enter privileged mode (no credential model initially) |
| Privileged EXEC | configure terminal | Enter global config |
| Global config | hostname <name> | Set validated label/prompt |
| Global config | interface <existing-port> | Select port; enter interface mode |
| Router interface | ip address <IPv4> <mask> | Set validated address/mask; derive connected route when usable |
| Interface | shutdown / no shutdown | Change admin state; derive operational state |
| Router global config | ip route <network> <mask> <next-hop> | Add static route; validate network and next-hop semantics; no invented reachable route |
| Config/if | exit / end | Return one level / privileged EXEC |
| Privileged EXEC | show ip interface brief | Read actual interface state |
| Router privileged EXEC | show ip route | Read actual routing table |
| Privileged EXEC | show running-config | Render config from current model |
| Switch privileged EXEC | show mac address-table | Read learned MAC table |
| EXEC (choose supported modes) | ping <IPv4> | Actual simulated probe |
| Appropriate modes | ? | Context-specific supported syntax/help |
| Privileged EXEC | copy running-config startup-config | Only support when real startup snapshot semantics implemented |

A command invalid in the current mode returns a clear error with no state mutation. Unsupported flags, abbreviations, privileged security and advanced commands should be explicitly unsupported, not accepted as no-ops. Initially require complete words except documented aliases; preserve stable interface names. Keep parser and mode state per device/terminal session; GUI editing uses same actions. Tests: mode transitions, unknown port, malformed mask, invalid IP, wrong mode, read-only show, shutdown/no shutdown, route add/remove if removal supported, ping actual trace. No fake copied output strings. Use original concise output formatting.
