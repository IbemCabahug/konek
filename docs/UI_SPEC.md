# Minimal Whiteboard — interaction specification

Owner approved style; specific spacing and components below are proposed defaults, subject to phone usability. No generated production design or assets included. Use original device symbols. Main canvas white #FFFFFF; surface #F1F5F9; line #CBD5E1; primary #2563EB; text #0F172A; success #0F766E; failure #B91C1C. Pair status colors with text or icons. Use system font for low overhead, monospace for CLI. No external font download, heavy imagery, glass, gradients or decoration.

## Screen layout
Home: three mode entry actions plus saved projects. No mandatory dashboard or signup. Workspace shared by all modes:
```
[Back] Lab title       [Save] [More]
[Device +] [Cable] [Undo if supported] [Fit]
+---------------------------------------+
|              white grid               |
|           Router — Switch             |
|                      |                |
|                     PC                |
+---------------------------------------+
[Topology] [Configure] [CLI] [Packets]
[Pause/Play] [Step] [Speed] [event status]
```
Inspector and CLI open bottom sheet in portrait, side panel in landscape when space permits. Lab objective overlay only in Learning/Troubleshooting. In MVP, omit undo if not implemented; do not show inert controls. Keep actual topology visible when practical. Use one renderer; try React Flow first, with pinch zoom documented by UI-01. Select device -> tap port -> tap destination -> choose compatible port; no cable drag precision requirement. Pan empty area, drag selected device, pinch zoom, fit view. Confirm destructive deletion; accessible alternatives to gestures. Maintain stable positions on rotation. Minimum comfortable touch targets around 48dp equivalent; verify actual phone scaling. Don't communicate failure using color alone.

## Mode behavior
Sandbox: free editing and save/export; no forced tutorial. Learning: objective, instructions, hint, check, progress and reset; checks against actual state/probe. Troubleshooting: intentionally faulty initial snapshot, no auto-repair, inspect evidence and repair, explain cause after verified success. Same canvas, same CLI, same engine and storage. Five initial labs in validation/SCENARIOS.md: 3 guided and 2 troubleshooting. No separate mode backend, no AI-generated grading, no accounts. Avoid sticky panels obscuring terminal/keyboard; implement only controls used by milestone.
