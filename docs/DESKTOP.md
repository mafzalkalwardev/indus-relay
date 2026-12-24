# INDUS RELAY Desktop — implementation plan and acceptance
## Goal
Ship a normal, visibly launched Electron application for the existing relay product on Windows. Preserve the web server and browser workflow. This phase is a desktop wrapper, not remote desktop software.

## Design
- Reuse the reviewed web interface as the main window, normal OS title bar and visible session controls.
- Local workspace starts a loopback-only Node HTTP server within the Electron main process while the app is open. Database lives in the OS app-data directory. A first-run native dialog displays the random setup token, and copies it only on explicit action.
- The Workspace menu allows connecting to an explicitly entered trusted HTTPS origin, or returning to the local workspace. The remote renderer has no preload or Node access. TLS certificate validation remains enabled.
- No tray agent, automatic startup, hidden window, remote control, screen capture, OS input injection or endpoint-security changes. Closing the application stops the local server.
- Electron 45.8.2 (Node 24) and electron-builder 26.18.0 are pinned for the desktop package; root web runtime remains dependency-free.

## Acceptance
- [ ] Local desktop startup shows the existing setup UI with a visible token prompt.
- [x] Source: the Electron renderer uses context isolation, sandboxing, no Node integration, blocked new windows and restricted navigation.
- [x] Source and policy tests: the only IPC is the connect dialog's explicitly submitted origin; validates bare HTTPS and sender identity.
- [ ] Runtime verification: desktop shutdown stops the local listener; no automatic startup.
- [ ] Real Electron smoke exercises local setup, renderer privilege denial, and ordinary session authorization.
- [ ] A standard Windows x64 NSIS installer is generated via a Windows build runner, retained as an artifact. Unsigned development preview, not production-certified.

## Data and operations
The existing local web app runs independently of Electron. Use the one visible local workspace, or connect the desktop client to a separately configured, trusted TLS relay. App data remains local and not encrypted at rest. Closing a local server stops service, not necessarily all database message retention; use the session's End control before quitting. An installer must not register autostart or start a Windows service.

## Out of scope
UltraViewer-style screen sharing/control and file transfer are separate, not available in this release. Any future support design requires clearly visible, explicit opt-in, per-session controls, separate security review and authorized testing.

## Preview build evidence
- Electron 45.8.2 bundled Node.js 24.24.0 and loaded SQLite in a local runtime check. Eleven root tests and GitHub Actions run 51492994693 passed.
- Cross-built Windows x64 portable directory with electron-builder `--win --x64 --dir --publish never -c.win.signAndEditExecutable=false`. No code signing or executable resource editing was applied. Verified PE32+ x64 GUI executable, ASAR entrypoint and bundled assets, and ZIP integrity. This is not a Windows launch test.
- Windows run 51492994563 passed root checks and dependency installation; its Electron smoke timed out, so NSIS packaging was skipped. See issue #6.
