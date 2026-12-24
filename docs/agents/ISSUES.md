# Vertical-slice backlog
Tracker: GitHub — https://github.com/mafzalkalwardev/indus-relay/issues. Completed local tracer slices are documented below; open follow-ups are GitHub issues #3–#7. Canonical triage labels cannot be created via the connector; existing labels are used.
1. **Owner setup and authentication** — setup token, passphrase, auth cookie, login/logout, API tests. ready-for-agent
2. **Enrollment and licenses** (blocked by 1) — issue, enroll, revoke, expiry, audit; tests. ready-for-agent
3. **Consented session lifecycle** (blocked by 1–2) — create, invite, request, approve/reject, revoke, expiry; tests. ready-for-agent
4. **Two-way relay** (blocked by 3) — read/send, ordered text, cleanup, access boundaries; tests. ready-for-agent
5. **Responsive visible workspace** (blocked by 1–4) — owner/member, rooms, licenses, audit, accessibility; browser verification. ready-for-agent
6. **Secure deployment and remote publication** (blocked by verified local preview) — private repo creation/access, TLS and review. ready-for-human
7. **Optional native Windows wrapper** — independent scope/consent review, Windows build runner, packaging and code signing. ready-for-human

## Open GitHub follow-ups
- [#3 — Browser and accessibility verification](https://github.com/mafzalkalwardev/indus-relay/issues/3)
- [#4 — Trusted HTTPS and cross-device test](https://github.com/mafzalkalwardev/indus-relay/issues/4)
- [#5 — Independent security and operations review](https://github.com/mafzalkalwardev/indus-relay/issues/5)
- [#6 — Optional visible Windows package](https://github.com/mafzalkalwardev/indus-relay/issues/6)
- [#7 — Release metadata and demo](https://github.com/mafzalkalwardev/indus-relay/issues/7)
