# M0 — execution checklist, not executed commands

Work one step at a time; no production code or full framework migration. Ask before installing SDK, creating repository or publishing. Use a scratch path outside production repository. Record output and exit status, not just checkmarks.

## A. Windows hardware/toolchain inventory (PowerShell)
```powershell
Get-CimInstance Win32_Processor | Select-Object Name,NumberOfCores,NumberOfLogicalProcessors
Get-CimInstance Win32_ComputerSystem | Select-Object @{N='RAM_GB';E={[math]::Round($_.TotalPhysicalMemory/1GB,1)}}
Get-PSDrive -PSProvider FileSystem | Select-Object Name,Free,Used
node --version
npm --version
git --version
Get-Command adb,java -ErrorAction SilentlyContinue
$env:ANDROID_HOME
$env:ANDROID_SDK_ROOT
```
Missing commands are blockers to corresponding tests, not permission to install automatically. No emulator. For phone record model/OS/RAM from settings; do not record serial in shared logs.

## B. Isolated upstream audit
Review source manifest, lockfile, .npmrc, lifecycle scripts, license, assets and workflow before install. Do not run unknown scripts blindly.
```powershell
git clone https://github.com/michael-borck/netsim.git netsim-audit
Set-Location netsim-audit
git rev-parse HEAD
git status --short
Get-Content LICENSE,package.json,.npmrc
Get-ChildItem src/engine,src/commands -Recurse -File | Select-Object FullName
# After approving dependency/script review:
npm ci
npm test
npm run build
```
If install is blocked, record exact reason. Do not silently switch package manager or delete lockfile. Review npm audit findings where connectivity permits; do not automatically apply breaking fixes. Pin exact upstream SHA and add notices only after adoption approved. Record source path + exported symbol + tests for device model, scheduler, switch forwarding, route lookup, ARP/ICMP, CLI, serialization and lab checker. Check use of timers, I/O, browser globals and UI coupling; real shell/network access is disallowed in core. Verify supported feature gaps with source, not README.

## C. Narrow spike
Run S01–S14 in validation/SCENARIOS.md using adapter/tests that match actual APIs. Prioritize S01–S06 and S08–S10; if unsupported, record gap. No fake outputs. Use a single minimal white canvas, add/move/connect devices, pinch zoom, simple terminal; prove success and failure from engine trace. Evaluate existing renderer and terminal before adding alternatives. Use browser test only internally. Evaluate small APK with bundled assets and no remote server.

## D. Acceptance record (fill with evidence)
| Gate | Required evidence | Status |
|---|---|---|
| Hardware | PC/phone specs and existing toolchain | Pending |
| License | pinned SHA, notices, dependency/asset review | Pending |
| Upstream | test/build commands, exit codes, counts | Pending |
| Protocol | cold ARP + echo, failed cable/subnet, two LANs and return path | Pending |
| Touch | add/move/connect, zoom, keyboard, rotate | Pending |
| APK | actual install and fresh offline launch | Pending |
| Storage | save/reopen, force-stop, export/import | Pending |
| Performance | measured baseline with method/device/build | Pending |
| Architecture | owner-approved one engine/renderer/storage choice | Pending |

Keep one concise TEST_REPORT.md and DECISIONS.md when results exist; no placeholder explosion. Report known gaps and unresolved blockers. Ask owner before M1. A desktop browser demonstration alone cannot pass Android gate.
