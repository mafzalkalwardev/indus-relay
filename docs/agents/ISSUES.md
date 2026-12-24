# Vertical-slice backlog
Tracker: local, until private GitHub repo is created and accessible. Labels: ready-for-agent, ready-for-human.
1. **Owner setup and authentication** — setup token, passphrase, auth cookie, login/logout, API tests. ready-for-agent
2. **Enrollment and licenses** (blocked by 1) — issue, enroll, revoke, expiry, audit; tests. ready-for-agent
3. **Consented session lifecycle** (blocked by 1–2) — create, invite, request, approve/reject, revoke, expiry; tests. ready-for-agent
4. **Two-way relay** (blocked by 3) — read/send, ordered text, cleanup, access boundaries; tests. ready-for-agent
5. **Responsive visible workspace** (blocked by 1–4) — owner/member, rooms, licenses, audit, accessibility; browser verification. ready-for-agent
6. **Secure deployment and remote publication** (blocked by verified local preview) — private repo creation/access, TLS and review. ready-for-human
7. **Optional native Windows wrapper** — independent scope/consent review, Windows build runner, packaging and code signing. ready-for-human
