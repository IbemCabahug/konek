# KONEK — M1 CLI Specification

**Updated:** 2026-12-01 (Milestone M1 complete)  
**Sources:** `docs/references/M1-CLI.md`, `docs/references/INDEX.md` (`CLI-01`..`CLI-04`)

KONEK provides an educational simulated CLI backed directly by `src/engine/` device state (`HostCliSession` for PCs/servers, `IosCliSession` for routers/switches). Commands never invoke a real OS shell and invalid input never mutates configuration.

---

## 1. Host / PC CLI (`HostCliSession`, prompt `<name>> `)

| Command | Behavior | Limitations / Error Rules |
|---|---|---|
| `ipconfig` | Displays interface admin/operational status, MAC, IPv4/prefix, dotted mask, and default gateway | Rejects unexpected flags |
| `ping [-c count] [-t ttl] <IPv4>` | Runs real simulated ICMP echo probes via scheduler (`count` default `4`, `1..20`; `ttl` `1..255`) | Literal IPv4 only in M1 (no DNS hostname resolution yet) |
| `arp -a` | Displays non-expired entries (`< 60s`) from `IpDevice.freshArpEntries()` | Only `-a` supported |
| `help` / `?` | Lists supported PC commands | Unknown commands print explicit error |

---

## 2. Router & Switch IOS-Style CLI (`IosCliSession`)

### Mode Hierarchy
- `user`: `<name>> `
- `privileged`: `<name># `
- `config`: `<name>(config)# `
- `config-if`: `<name>(config-if)# `

### Command Matrix

| Mode | Command | Target | Effect & Validation |
|---|---|---|---|
| `user` | `enable` | Router, Switch | Enters `privileged` mode (no password model in M1) |
| `user`, `privileged` | `ping [-c N] [-t TTL] <IPv4>` | Router | Runs simulated ICMP echo probes (rejected on L2 switches) |
| `privileged` | `configure terminal` (`conf t`) | Router, Switch | Enters `config` mode |
| `privileged` | `show ip interface brief` | Router, Switch | Prints live interface IP, admin status, and operational protocol status |
| `privileged` | `show ip route` | Router | Prints connected (`C`) and static (`S`, `S*`) routes (rejected on switches) |
| `privileged` | `show running-config` | Router, Switch | Renders current device configuration directly from live model |
| `privileged` | `show mac address-table` | Switch | Prints live non-expired learned MAC entries (`< 300s`) (rejected on routers) |
| `privileged` | `copy running-config startup-config` | Router, Switch | Snapshots rendered running config into `device.startupConfig` |
| `privileged` | `disable` / `exit` | Router, Switch | Returns to `user` mode |
| `config` | `hostname <name>` | Router, Switch | Validates `^[A-Za-z][A-Za-z0-9_-]{0,31}$` and updates `device.name` |
| `config` | `interface <port>` | Router, Switch | Selects exact existing port (`g0/0`–`g0/3` or `p1`–`p8`) and enters `config-if` |
| `config` | `ip route <net> <mask> <next-hop>` | Router | Validates IPv4, contiguous mask, zero host bits in `<net>`, and reachable connected next-hop |
| `config` | `no ip route <net> <mask> [<next-hop>]` | Router | Removes matching static route |
| `config-if` | `ip address <IPv4> <mask>` | Router | Validates IPv4, contiguous mask, and valid host address (rejects net/broadcast for `<= /30` and switch ports) |
| `config-if` | `no ip address` | Router | Clears interface IPv4 address |
| `config-if` | `shutdown` / `no shutdown` | Router, Switch | Sets interface admin state (`up = false` / `up = true`) |
| `config`, `config-if` | `exit` / `end` | Router, Switch | `exit` steps up one mode; `end` returns to `privileged` |
| Any | `?` / `help` | Router, Switch | Prints commands valid for the active mode |

**Tested in:** `tests/cli.test.ts`, `tests/scenarios-s01-s14.test.ts` (`S11`), `tests/labs-headless.test.ts` (`L03`–`L05`).
