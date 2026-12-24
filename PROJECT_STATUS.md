# Project status
type: web
repo: https://github.com/mafzalkalwardev/indus-relay (main published)
live: managed HTTPS pilot

0.5.0 adds a focused mobile controller, opt-in live typing and dictation, receiver-approved formatting, optional profile registration and owner session management. See docs/TESTING.md for activation and recovery. Windows signing and physical-device validation remain open.

Desktop 0.4.1 adds a user-opened, framed presenter window with local pin, opacity, size and disconnect controls. Uses the existing 0.4.0 server. See docs/TESTING.md.

0.4.0 adds consent-based presenter prompts within the active session. See docs/TESTING.md. Enrollment remains account-based. No hardware fingerprint, background agent or OS overlay.

- [x] 0 intake — done
- [x] 1 docs — done
- [x] 2 github — done: source tree published and verified via connector
- [x] 3 issues — done: docs/agents/ISSUES.md and GitHub issues #3–#7
- [x] 4 backend — done: unit/integration checks
- [x] 5 frontend — implemented; browser verification pending
- [x] 6 review — done for local scope; see docs/VERIFICATION.md
- [x] 7 media — logo, OG and workflow done; screenshots/demo skipped (Chromium unavailable)
- [x] 8 readme — done
- [ ] 9 ship — source published; local distribution done; GitHub release/tag and deployment pending
- [x] 10 closeout — local checkpoint; graphify skipped (not installed)

## Notes
- User explicitly authorized use of the connected GitHub integration instead of CLI. The connected account was verified in a prior turn. Owner created the repository and authorized publication; all 58 files synced with a matching tree hash.
- Repository visibility managed by owner; GitHub reported private at the time of publication. No deployment, secrets, real customer data, paid services or unsafe OS-level features.
- The tool environment provides no move_agent_to_root hook; all commands ran in the dedicated local project directory.
- Browser script exists but could not start Chromium due to a missing executable. Responsive visual checks, screenshots and demo video must be run on a browser-equipped machine.
- The zero-dependency, local Node/SQLite version is runnable and tested at the HTTP boundary. The original web-only preview did not ship native Windows packaging or external HTTPS deployment; see Desktop phase below.

- Initial published commit bcd8bccd088dc5d99f2427d86d8c12a8aa4a4226 passed the GitHub Actions test workflow (run 51490721643).

## Desktop phase
- Electron visible local workspace and trusted HTTPS connect mode implemented; root app remains independently runnable.
- Eleven local tests and regular GitHub CI passed. Windows x64 portable package was cross-built and its PE/ASAR/ZIP verified. Windows runtime smoke timed out, so NSIS installer and real Windows launch remain unverified.
- No screen sharing, remote input, file transfer, autostart, hidden window, service or unattended access.

## Central deployment
Windows run 51494599192 supersedes the earlier timeout. Electron two-user testing, installer build and packaged first launch passed. Full installation and physical-device testing remain open.
The managed HTTPS entrypoint and SQLite volume configuration are prepared. Local TLS testing passed with two clients and two backend restarts. Railway reports a successful deployment. Physical device validation remains pending. See deploy/README.md.


## Operations review (#5)
Two local account recovery tests passed with isolated fixtures. See docs/RECOVERY.md. Production restore, capacity measurement and independent review remain pending.

## Browser sharing preview
Approved two-person rooms support explicit video-only direct sharing in compatible browsers. See docs/SCREEN_SHARING.md. Automated synthetic Chrome testing passed. Real source selection, physical-device testing and production rollout are pending. The Windows pilot now asks permission for microphone, camera and individual window shares.

## 0.2.0 pilot
Explicitly accepted file exchange, voice and video calling, and one-computer testing instructions are in docs/TESTING.md. Physical-device and production readiness validation remain open.

## 0.3.0 pilot
Concurrent independently approved call, screen and file exchange. One combined poll per client. Optional short-lived TURN configuration is documented in docs/TESTING.md. Windows signing and independent production review are outstanding.
