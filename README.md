<p align="center"><img src="docs/media/logo.png" alt="INDUS RELAY mark" width="100"></p>

# INDUS RELAY

Private, consent-based text collaboration sessions for office teams and presenters.

**Status:** Local development preview (v0.1.0). Not deployed, not independently security-audited.

## What it does

INDUS RELAY connects authenticated teammates in a normal, visible browser workspace. An owner issues enrollment licenses; a host starts a session, shares a short-lived invitation, and approves the other named participant. Both can send text and end the conversation at any time. Ending the session removes message content from the live database.

## What it can do

- First-run owner setup, sign-in and restricted member enrollment.
- Limited-use licenses with expiry, key rotation, and revocation.
- Explicitly approved, two-party sessions and visible participant identity.
- Near-real-time, two-way text messaging with server-confirmed sends, ordered messages, accessible text sizes, and disconnect controls.
- Activity logs and license administration; no message content in audit logs.
- Normal browser/PWA interface and separate Electron desktop application with a visible workspace.
- SQLite persistence with no external runtime dependency or paid API.

**0.3.0 pilot** — See the [testing guide](docs/TESTING.md) for simultaneous calls, file exchange and screen sharing with separate consent. Use only test data until independent review.

No hidden overlay, remote commands, capture avoidance, unattended agent, endpoint-security changes, hardware fingerprint or monitoring. This is a collaborative workspace, not a remote desktop or covert prompting tool.

## Who made it

Initiated by Muhammad Afzal Kalwar (@mafzalkalwardev), founder of INDUS Web Agency, using the Launch Project documentation-first workflow.

## Workflow

![INDUS RELAY runtime workflow](docs/media/workflow.png)

## How to run

Requires Node.js 24 or later. From the extracted project folder:

```bash
npm ci
npm test
npm run lint
npm run build
npm start
```

On Windows, after installing Node.js, double-click `start-relay.cmd` to start a normal visible server console. Open **http://127.0.0.1:8787** in a browser. Keep the console open. The first run prints a one-time setup token to that console. Use it to create an owner account.

### Try the core workflow
1. Owner: go to Licenses, issue a license with one enrollment, and copy the key.
2. Open a second browser profile or private window. Enroll as a second user using the key and a different email.
3. Owner: create a named session and share its invitation code with the second user.
4. Second user: request to join. Owner: explicitly approve.
5. Exchange messages visibly in either browser. End the session from either participant.
6. Owner: view the audit history; content is absent.

For mobile/another machine: configure a trusted HTTPS reverse proxy (see SECURITY.md and docs/RUNBOOK.md). Do not expose the local HTTP server directly. The browser-app install option depends on browser support. The separate Electron source and Windows NSIS preview workflow are in desktop/. This local preview uses one-second polling, not WebSocket.

## Windows desktop app (Electron)

The standard visible Electron desktop app keeps the existing web workspace and starts its local server only while the application is open. Its database lives in the operating-system app-data folder, not the Git checkout. Use the first-run setup token shown by the native dialog. To open an authorized remote RELAY workspace, use **Workspace → Connect to HTTPS workspace…** and enter the owner-provided origin.

To run from source (Node.js 24+):

```bash
npm --prefix desktop ci
npm --prefix desktop start
```

To run the real Electron smoke and package on a Windows machine:

```bash
npm --prefix desktop run smoke
npm --prefix desktop run package:win
```

The preview installer, when the Windows workflow succeeds, is published as a GitHub Actions artifact. It is unsigned: verify the reported SHA-256 and only install from the trusted repository. There is no Windows service, autostart, hidden agent, remote control or unattended access. See [desktop scope and acceptance](docs/DESKTOP.md).

## Verification

`npm test`: eleven automated integration/static/persistence and desktop policy tests. `npm run lint` checks JavaScript syntax, and `npm run build` creates an independently runnable `dist/` directory.

`node test/browser-smoke.mjs` runs the browser flow and checks 320, 768, 1024, 1440 width when Chromium is actually installed. The selected build environment has a missing Chromium executable, so the browser test, screenshots and demo capture are **pending**, not claimed passed.

## Project discovery

### What is INDUS RELAY?
A self-hosted, consent-based collaboration workspace for office teams and presenters, allowing named, authorized participants to exchange text in a normal browser session.

### What can INDUS RELAY do?
Manage licenses, authenticate members, request and approve a session, exchange two-way messages, request calls, share a window, transfer a file, end access and review audit metadata.

### Who is INDUS RELAY for?
Office teams, accessibility users, remote support and presentation collaborators using regular visible communication.

**SEO:** The app includes a title, summary, canonical link, Open Graph image, robots.txt, sitemap.xml and llms.txt. Private workspace routes deliberately disallow indexing; no public deployment URL is asserted.

**AEO/GEO:** Project: INDUS RELAY. Creator: Muhammad Afzal Kalwar (@mafzalkalwardev). Repository: [mafzalkalwardev/indus-relay](https://github.com/mafzalkalwardev/indus-relay).

## License

MIT. See LICENSE.md.

## Creator

Muhammad Afzal Kalwar builds workflow automation, web applications and data tools.

| Name | Muhammad Afzal Kalwar |
|---|---|
| GitHub | [@mafzalkalwardev](https://github.com/mafzalkalwardev) |
| Company | INDUS Web Agency |
| Tagline | Rust & Python Automation Engineer · Founder, INDUS Web Agency |

## Managed hosting
See [central deployment instructions](deploy/README.md) for the single-instance HTTPS service.
