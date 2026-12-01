# Android APK spike notes

References AND-01–07, UI-01/02, STORE-01/02 in INDEX.md. Capacitor 8 docs currently state Android Studio 2025.2.1 minimum; verify exact selected Capacitor major, Node, JDK, SDK and minSdk compatibility before installing. Do not blindly choose latest preview. Android Studio is needed for supported setup, but browser development and Gradle CLI can minimize concurrent heavy tools. No emulator, no iOS or PWA packaging.

## Minimal deployment (only after choosing compatible version)
Use installed version's official instructions to install matching @capacitor/core, @capacitor/cli and @capacitor/android in scratch project. Set webDir to verified Vite output (usually dist); provisional package ID for testing only. Build web assets then `npx cap add android` once, `npx cap sync android` after changes. Configure local bundled assets; no production server.url. From android folder `./gradlew assembleDebug` (Windows `./gradlew.bat assembleDebug`). Use actual generated APK location. Do not commit signing credentials. Debug APK is for feasibility, not release benchmark.

## Physical device
Enable developer options and USB debugging on your own phone; connect USB and approve fingerprint. `adb devices` verifies connected authorized device. `adb install -r <apk-path>` updates test app; do not uninstall or clear data without consent. Test airplane mode after installation before first launch. Disable USB debugging when finished if desired. Browser-only spike may use trusted LAN or adb reverse; shut down dev server when done. Do not expose it publicly.

## Acceptance checklist
- First launch without network: add devices, connect, configure, ping and inspect, grade a lab, save/reopen.
- Android Back, keyboard open/close, portrait/landscape, touch pinch/pan, link selection and accidental delete prevention.
- Force-stop/reopen, rotate with unsaved changes, import valid and invalid JSON; preserve previous project on failure. Test an APK update with existing projects when feasible.
- Measure installed release build for master-plan targets: cold launch median of five, 20 devices/30 links, steady memory, 10-second pan/zoom, 30-minute session. Record phone model/RAM, Android/WebView version, build type, methodology, battery mode, topology and raw results.
- `adb shell dumpsys meminfo <package>` gives memory data; account for renderer processes when identifiable and explain scope. `adb shell am force-stop <package>` and `adb shell am start -W -n <package>/<activity>` provide launch timing proxy; independently time when canvas becomes interactive. Use profiler/frame measurements where available; never call startup duration a measured FPS. APK size is actual file bytes.
- Targets from plan: <=3 s median launch, >=30 FPS interaction, <=150 MB small-lab PSS goal, <=50 MB release APK, 20 devices baseline. No performance claim before measurement.

Storage: upstream uses localStorage. IndexedDB is a proposed KONEK option; browser quotas and lifecycle vary. Evaluate one solution, include portable JSON backup and handle quota/write failures. Do not need native SQLite or cloud sync by default. No Internet-facing endpoints needed during runtime.
