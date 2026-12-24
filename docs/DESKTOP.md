# Windows 0.3.0 pilot

Use the [test guide](TESTING.md) with test accounts. The desktop app runs a local server on loopback until it switches to the hosted workspace or quits. The local data directory is separate from hosted storage. A fresh local profile needs the setup token shown in a native dialog. Workspace → Copy local workspace address makes two-profile testing possible.

The workspace runs sandboxed with context isolation and no Node integration. The connection dialog cannot capture devices. The workspace prompts for each camera or microphone request. Sharing on Windows requires selecting an individual window through a native confirmation dialog. Cancel is the default. The browser can also use its own source picker. Deny unexpected prompts. Never connect to an untrusted workspace.

Verify SHA256SUMS.txt in the Actions artifact before installation. The preview is unsigned. Do not bypass endpoint protections. Quit the app before updating. To remove the application use Windows Settings → Apps → Installed apps → INDUS RELAY → Uninstall. Uninstallation need not erase profile data. Back up the local workspace first.
