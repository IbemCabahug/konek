# KONEK — CLI Specification

**Updated:** 2026-12-02 (Milestone M5 complete)  
**Sources:** `docs/references/M1-CLI.md`, `docs/references/INDEX.md` (`CLI-01`..`CLI-04`)

KONEK provides an educational simulated CLI backed directly by `src/engine/` device state (`HostCliSession` for PCs/servers, `IosCliSession` for routers/switches). Commands never invoke a real OS shell and invalid input never mutates configuration.

---

## 1. Host / PC CLI (`HostCliSession`, prompt `<name>> `)

| Command | Behavior | Limitations / Error Rules |
|---|---|---|
| `ipconfig` | Displays interface medium (`Ethernet` / `Wi-Fi`), status, MAC, SSID, IPv4/mask, IPv6, gateway, and DNS server | Rejects unknown flags |
| `ipconfig /renew` / `/release` | Runs DHCPv4 DORA discovery/lease (on active `eth0` or associated `wlan0`) or releases lease/gateway/DNS | Requires operational physical interface + reachable LAN DHCP server |
| `wifi status` / `wifi connect <ssid> [pw]` | Displays `wlan0` association or configures target SSID and optional WPA2 passphrase | AP must have radio enabled and matching SSID/passphrase |
| `ping [-c count] [-t ttl] <IPv4\|IPv6>` | Runs real simulated ICMP or ICMPv6 echo probes (`count` `1..20`, `ttl` `1..255`) | Literal IPv4/IPv6 only; use `nslookup` for DNS resolution |
| `tracert [-m max-hops] <IPv4\|IPv6>` / `traceroute` | Runs incrementing-TTL / Hop-Limit probes (`max-hops` `1..30`) | Stops on echo reply, terminal unreachable, or max hops; `*` on hop timeout |
| `nslookup <host> [<dns-ip>]` | Queries local simulated DNS server (UDP 53) for an A record | Reports `NXDOMAIN`, `refused` (DNS off), or `timed out` |
| `curl <url>` / `http <url>` | Resolves hostname via DNS if needed, opens TCP handshake, and fetches HTTP path | Supports `http://host[:port][/path]`; `/` and `/index.html` return `200 OK`, unknown paths `404 Not Found`; HTTPS rejected |
| `arp -a` / `ndp -a` | Displays non-expired IPv4 ARP or IPv6 NDP neighbor cache entries (`< 60s`) | Only `-a` supported |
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
| `user`, `privileged` | `ping [-c N] [-t TTL] <IPv4\|IPv6>` | Router | Runs simulated ICMP / ICMPv6 echo probes (rejected on L2 switches) |
| `user`, `privileged` | `traceroute [-m N] <IPv4\|IPv6>` | Router | Runs incrementing-TTL ICMP / ICMPv6 probes (rejected on L2 switches) |
| `user`, `privileged` | Read-only `show <...>` | Router, Switch, AP | All read-only `show` commands below run in both `user` and `privileged` modes; `show running-config` remains restricted to `privileged` |
| `config`, `config-if` | `do show <...>` | Router, Switch, AP | Executes any `show` command directly from config modes without leaving configuration mode |
| `privileged` | `configure terminal` (`conf t`) | Router, Switch | Enters `config` mode |
| `privileged` | `show ip interface brief` | Router, Switch | Prints live interface IP, admin status, and operational protocol status |
| `privileged` | `show ip route` | Router | Prints connected (`C`), static (`S`, `S*`), OSPF (`O [110/cost]`), and RIP (`R [120/metric]`) routes |
| `privileged` | `show ip protocols` / `show ip ospf neighbor` | Router | Shows active RIP/OSPF parameters, Router ID, and neighbor adjacencies |
| `privileged` | `show access-lists` / `show ip nat translations` | Router, Firewall | Shows forward ACL rules/policy, NAT masquerade rules, and live PAT mappings |
| `privileged` | `show ipv6 interface brief` / `show ipv6 route` / `show ipv6 neighbors` | Router, Firewall | Shows IPv6 addresses, routes, and NDP cache |
| `privileged` | `show wireless` | AP | Displays AP radio, SSID, security, channel, uplink, and client association state |
| `privileged` | `show running-config` | Router, Switch, AP | Renders current device configuration directly from live model |
| `privileged` | `show mac address-table` | Switch | Prints live non-expired learned MAC entries (`< 300s`) (rejected on routers) |
| `privileged` | `show vlan brief` | Switch | Prints configured VLAN IDs and access port assignments (rejected on routers) |
| `privileged` | `show interfaces trunk` | Switch | Prints trunk ports, native VLAN, and allowed VLAN lists (rejected on routers) |
| `privileged` | `show spanning-tree` | Switch | Prints Root ID, Bridge ID, and forwarding/blocking port roles (rejected on routers) |
| `privileged` | `show port-security` | Switch | Prints port-security enable state, max MACs, learned MACs, violation mode/count, and `err-disabled` status |
| `privileged` | `copy running-config startup-config` | Router, Switch | Snapshots rendered running config into `device.startupConfig` |
| `privileged` | `disable` / `exit` | Router, Switch | Returns to `user` mode |
| `config` | `hostname <name>` | Router, Switch | Validates `^[A-Za-z][A-Za-z0-9_-]{0,31}$` and updates `device.name` |
| `config` | `router rip` / `router ospf [1]` / `ospf router-id <IP>` | Router | Enables/disables RIPv2 or Single-Area OSPF Area 0 (and sets Router ID) |
| `config` | `access-list <permit\|deny> <ip\|icmp\|tcp\|udp> <src\|any> <dst\|any> [eq <port>]` | Router, Firewall | Adds forward ACL filter rule (remove with `no access-list <handle \| all>`) |
| `config` | `ip nat inside source overload <out-iface> [<src-cidr>]` | Router, Firewall | Enables/disables masquerade PAT overload on outside interface |
| `config` | `ipv6 unicast-routing` / `ipv6 route <cidr> <next-hop>` | Router, Firewall | Enables IPv6 forwarding or adds/removes IPv6 static routes |
| `config` | `vlan <1-4094>` | Switch | Creates/registers VLAN ID in `SwitchDevice.createdVlans` |
| `config` | `spanning-tree [mode stp \| priority <0-61440>]` / `no spanning-tree` | Switch | Enables STP, sets bridge priority (multiple of `4096`), or disables STP (rejected if active L2 loop) |
| `config`, `config-if` | `interface <port \| port.id>` | Router, Switch | Selects physical port (`g0/0`–`g0/3`, `p1`–`p8`) or creates/selects router dot1Q subinterface (`g0/0.10`) |
| `config` | `no interface <port.id>` | Router | Deletes router dot1Q subinterface and removes routes bound to it |
| `config` | `ip route <net> <mask> <next-hop>` | Router | Validates IPv4, contiguous mask, zero host bits in `<net>`, and reachable connected next-hop |
| `config` | `no ip route <net> <mask> [<next-hop>]` | Router | Removes matching static route |
| `config-if` | `encapsulation dot1q <1-4094>` | Router (subinterface) | Binds dot1Q VLAN tag (`1..4094`) to router subinterface; rejects duplicates on same parent |
| `config-if` | `switchport mode <access \| trunk>` | Switch | Sets port mode (`access` or `trunk`) |
| `config-if` | `switchport access vlan <1-4094>` | Switch | Assigns access VLAN (`1..4094`) |
| `config-if` | `switchport trunk native vlan <1-4094>` | Switch | Sets untagged trunk native VLAN (`1..4094`) |
| `config-if` | `switchport trunk allowed vlan <all \| list>` | Switch | Sets allowed VLANs (`all`, comma list, or hyphen ranges `10-20`) |
| `config-if` | `switchport port-security [maximum <1-16> \| violation <restrict\|shutdown>]` | Switch | Enables/disables (`no switchport port-security`) MAC lock and violation handling |
| `config-if` | `ip address <IPv4> <mask>` / `ipv6 address <IPv6>/<prefix>` | Router, Firewall | Configures or clears (`no ip address` / `no ipv6 address`) interface IPv4/IPv6 |
| `config-if` | `shutdown` / `no shutdown` | Router, Switch | Sets interface admin state (`up = false` / `up = true`; clears port-security `err-disabled` on switches) |
| `config`, `config-if` | `exit` / `end` | Router, Switch | `exit` steps up one mode; `end` returns to `privileged` |
| Any | `?` / `help` | Router, Switch | Prints commands valid for the active mode |

**Tested in:** `tests/cli.test.ts`, `tests/scenarios-s01-s14.test.ts` (`S11`), `tests/labs-headless.test.ts` (`L03`–`L05`), `tests/m3-vlan-traceroute.test.ts`, `tests/m3-stp.test.ts`, `tests/m3-services.test.ts`, `tests/m4-wireless.test.ts`, `tests/m4-routing.test.ts`, `tests/m4-security-nat.test.ts`, `tests/m4-ipv6.test.ts`.
