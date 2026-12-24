# Verification — v0.1.0
## Automated results
Seven tests verify secure setup, login/logout, passwords and token hashing, capacity and rotation, revocation, room approval, two-way messages, idempotency, cross-room denial, retention, session expiry, CSRF/error bounds, static assets, and database persistence across reopen. See test/api.test.mjs and test/static.test.mjs.
- npm test — passed
- npm run lint — passed syntax checks
- npm run build — passed
- node test/browser-smoke.mjs — blocked before browser opened (the Chromium launcher refers to a missing binary). Not a visual verification.
## Review
API routes check authentication, membership, role, consent, time limits and input bounds. Mutation routes require same-origin requests. No secrets or test database are committed. Use only a controlled loopback server or independently reviewed HTTPS deployment. Message removal is logical database deletion, not independently verified forensic erasure.
## Open work
Browser visual/keyboard/assistive-technology review, cross-device real network test, native installer if separately scoped, independent threat model and security assessment, private GitHub repository plus CI, hosted deployment with TLS and live operations.

## Remote CI
The initial published source snapshot passed the GitHub Actions test workflow: https://github.com/mafzalkalwardev/indus-relay/actions/runs/51490721643. Browser visual execution remains pending.

## Electron desktop preview
Eleven tests passed in regular CI: https://github.com/mafzalkalwardev/indus-relay/actions/runs/51492994693. Cross-built portable Windows x64 executable and verified package content. Real Windows Electron smoke timed out in https://github.com/mafzalkalwardev/indus-relay/actions/runs/51492994563; NSIS installer skipped. Portable executable is unsigned and not runtime/installation verified.
