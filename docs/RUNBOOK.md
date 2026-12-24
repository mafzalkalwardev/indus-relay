# Run
## Requirements
Node.js 24+ and npm. On Windows use PowerShell or CMD. No npm dependency downloads are required.
## Setup
From the project directory: npm ci; npm start. Open http://127.0.0.1:8787. Setup needs the one-time token printed to the server terminal; create the owner account with a strong passphrase. Install a browser app using the browser menu where supported.
## Develop
npm run dev
## Test
npm test
npm run lint
## Build
npm run build
## Deploy
The hosted pilot uses the separate [managed entrypoint](../deploy/README.md). See the [account recovery drill](RECOVERY.md) before deployment changes. For authorized LAN/remote use, arrange a trusted HTTPS origin and reverse proxy to the loopback Node service. Set RELAY_PUBLIC_ORIGIN=https://your-verified-host, keep RELAY_BIND=127.0.0.1 and restrict database permissions; do not expose the Node process directly. Confirm TLS and access with an independent security review before customer use. Repository: https://github.com/mafzalkalwardev/indus-relay. Use the authorized integration or normal Git from an authenticated environment to sync reviewed changes. Do not publish the data directory.
## Environment
See .env.example (set in the shell; no automatic .env loader).

## Electron desktop
With Node.js 24+, run `npm --prefix desktop ci` and `npm --prefix desktop start` from the repo root. The local server binds to loopback on an available port and stops when the app exits. On Windows run `npm --prefix desktop run smoke` then `npm --prefix desktop run package:win`; see the Desktop Windows preview workflow for the unsigned installer and SHA-256 artifact. To connect to an existing workspace use the menu and enter a trusted HTTPS origin (no paths or credentials).
