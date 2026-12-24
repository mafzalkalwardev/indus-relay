# Architecture
Node HTTP server serves static same-origin assets and versioned JSON endpoints. Browser clients use authenticated, short-interval polling for session state, and POST text to the server. All controls and content are visibly rendered in a regular browser window. No OS integration, stealth or automatic launch.
- server/store.mjs: SQLite schema, transactions, hashed license/token lookup, authorization, retention, audit.
- server/security.mjs: scrypt passwords, random tokens, SHA-256 lookups, cookie and origin safeguards.
- server/app.mjs: request routing, bounded JSON, security headers, rate limiting and explicit role checks.
- public/: ordinary responsive living workspace, installable manifest and static asset service worker (no background messaging).
- test/: node:test integration tests with isolated database and server.
Schema: users, enrollments, auth_sessions, rooms, participants, messages, audit. A host opens a room; another authenticated account requests via invite; host grants access. Membership is checked each read/write. Ending or leaving ends the two-party room and deletes all message content; expiry is enforced at reads and maintenance. Audit stores event types, actor IDs, room IDs and timestamp, never text.
