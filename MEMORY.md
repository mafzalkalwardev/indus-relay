# Memory
## Decisions
- 2026-12-23 — INDUS RELAY, private-repository, Windows-first, ordinary browser workspace; user authorized connector instead of blocked GitHub CLI.
- 2026-12-23 — Build a consent-based ordinary collaborative text workspace; always visible, host approval, either participant can end, ephemeral message content and audit metadata.
- 2026-12-23 — Native Rust/Tauri toolchain unavailable and external packages not required; deliver installable browser app first. Native Windows package is an explicitly deferred item.
## Stack
- Node.js 24 built-in HTTP, SQLite (node:sqlite), crypto, node:test — self-contained, no network downloads required.
- Plain accessible HTML/CSS/JavaScript (PWA), local fonts — lightweight and resilient.
- Git, GitHub Actions; external GitHub publishing pending a private repository accessible to the connector.
## Paid later
- Hosted TLS/reverse proxy infrastructure and independent security review if moving beyond controlled self-hosted use; no paid services provisioned.

- 2026-12-23 — Local source and distribution verified with seven tests; API safety and consent controls tested. Browser binary missing, so real browser verification is open.
- 2026-12-23 — License expiry/revocation and session ending remove text from the live database; forensic deletion is not promised. Private routes intentionally noindex; no external SEO publication.

- 2026-12-23 — Owner created the GitHub repository and authorized publication. Repository visibility is managed by the owner. Connector sync is used because direct GitHub CLI network access is unavailable.

- 2026-12-23 — GitHub publication succeeded via connector with an exact source-tree SHA match. Initial main CI passed. Remote history contains snapshot commits; original local history is retained in the delivered Git bundle. Open follow-ups: #3–#7.

- 2026-12-23 — User requested an Electron desktop application. Add a separate, pinned desktop package with a visible local window, explicitly selected trusted HTTPS connection, and Windows NSIS preview. Preserve existing root zero-dependency web runtime and security boundaries.

- 2026-12-23 — Electron source published with pinned lockfile; root CI passed 11 tests. Cross-built unsigned Windows portable bundle with verified PE/ASAR/ZIP; Windows CI timeout left launch and NSIS packaging open (issue #6).

- Managed deployment uses a separate entrypoint, one SQLite volume and explicit HTTPS edge. No infrastructure provisioned.
