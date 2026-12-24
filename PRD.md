# PRD — INDUS RELAY

## Problem
Teams and presenters need a simple, explicit, two-way communication session between a workstation and another authorized device without exchanging phone numbers or installing an unattended remote-control agent.

## Users
Office teams, remote support staff, meeting coordinators, accessibility users, and presentation collaborators using Windows or a mobile browser.

## Stories
- As a workspace owner, I can initialize my self-hosted workspace securely, issue/revoke enrollment licenses, and view non-content audit events.
- As a member, I can enroll with a one-time or limited-use license, sign in, and start a named collaboration session.
- As an invited member, I can request to join with a short-lived invitation and see that the host must approve me.
- As the host, I explicitly approve or reject a named participant, send ordinary text messages, and end a session at any time.
- As a participant, I can read and send messages in a clearly labeled, normal-size, two-way session workspace and leave at any time.
- As either participant, I can see the connected session status, sender, and delivery acknowledgement. The receiver can adjust text size for accessibility.
- As an administrator, I can view enrollment counts, active rooms, and security events without reading message bodies.
- As an operator, I can run the app without paid APIs or npm dependencies and install the web interface as a normal browser app when served securely.

## Non-goals
- No covert or always-on-top overlay, click-through surfaces, capture avoidance, hidden activity, device fingerprinting, background persistence, endpoint defense changes, remote command execution, exam assistance or surveillance.
- No remote desktop, voice recording, screen capture, file transfer, external payment service, hardware-bound DRM, or unattended control in 0.1.x. A scoped ordinary Electron desktop wrapper and unsigned development installer may be added separately (docs/DESKTOP.md).
- No public SaaS deployment; this version is designed for controlled local/self-hosted use. Production deployment requires independent security review, TLS, capacity tests and backup policy.

## Success
A new owner sets up an account, issues an enrollment license, enrolls a second member, starts a room, approves the guest, exchanges messages in both directions, ends the room, and verifies that no text remains accessible. All unit and integration checks pass. The browser interface is responsive at 320, 768, 1024 and 1440 px.

## Constraints
Free stack; repository visibility managed by its owner. Zero external runtime dependencies. Node.js 24+, SQLite, built-in crypto, and normal browser APIs. Same-origin deployment only. Loopback bind default; remote access requires HTTPS via an operator-controlled reverse proxy. Text only, 2000 chars per message, 200 messages per room; short-lived invitation, 8h maximum session lifetime. License limits control enrollment, not billing.

## Acceptance criteria
- [x] First-run setup uses a non-default secret; passwords and bearer secrets are never stored in plaintext.
- [x] Member enrollment is atomically limited by valid, unexpired licenses; revoked licenses deny future requests.
- [x] Authentication, authorization, CSRF checks, rate and input limits; no access across sessions.
- [x] Invitation requests require host approval; participant identity, state and end/leave controls remain visible.
- [x] Two-way messages have server ordering and sender attribution; ending or leaving clears content and session access.
- [x] Admin license and audit views report only appropriate metadata.
- [x] Visible workspace implemented, no stealth functionality, no hidden agent; [ ] browser responsive verification.
- [x] Automated backend tests, build/lint, documented local and secure deployment paths; browser smoke test provided but execution blocked by missing browser executable.
