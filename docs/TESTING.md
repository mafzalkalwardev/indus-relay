# INDUS RELAY 0.2.0 pilot

## One Windows PC without hosted credentials

Install the preview from the verified CI artifact. Launch the local workspace. For a fresh local database use the first-run token to create a local owner account. Workspace → Owner setup token can reopen the prompt before setup. Existing local accounts are preserved. Select Workspace → Copy local workspace address, then paste the loopback URL into a Chrome private window on the same PC. Keep the desktop app running. This address changes after restart. Enroll the browser as device B below. For two browser profiles, use this address in both and sign into the first profile with the local owner. Some cameras support only one app at a time.

## Two devices or two profiles

Use two separate accounts on the same trusted, non-guest Wi-Fi. Start with Chrome or Edge on a laptop and Chrome on Android. A second browser profile works for a single-computer dry run. Connect headphones to prevent feedback.

1. Use the same HTTPS workspace on both devices. Windows starts in an independent local database. Use Workspace → Connect to HTTPS workspace and enter only the trusted origin. Changing workspaces ends calls. Never enter a hosted password into an unfamiliar workspace.
2. Sign in as the existing owner. Issue a short-lived license with capacity one under Licenses. On device B choose Enroll and use it with a different email and passphrase. If the workspace already shows Sign in, setup tokens cannot reset it.
3. On A start a session and copy the invitation. Join on B. Before approval verify that no collaboration controls are available. Approve B on A, then exchange messages in both directions.
4. Send a small non-sensitive text file. First decline, then send again and accept. Verify the file name, size and contents using Save file. Nothing should download before Save. Choose Done before testing calls. One file per transfer, up to 10 MiB, supported types listed by the picker. Only accept files from a trusted person. Never open unexpected files.
5. Try a voice call. Accept, allow the microphone on both sides, verify two-way sound and mute. Hang up. Repeat with video and verify camera pause, device indicators and hang-up. A second permission prompt may come from the OS.
6. Request screen sharing. After acceptance, choose one harmless window. Check readability, send a chat message and stop from B. Repeat and close the session. Verify camera and capture indicators turn off. No keyboard, clipboard or mouse control.
7. Repeat on different networks only after the same-network check. If chat works but media fails, try the same Wi-Fi with client isolation disabled by the network operator. No external STUN or TURN service is configured. Direct connections may reveal network addresses. Keep the app open and in the foreground. Network loss or permission denial requires a new request.

## Release scope

Single-instance pilot. One explicitly accepted activity at a time, either participant can stop. Calls, screen video and file bytes travel peer to peer. Temporary connection descriptions and file name, length and digest pass through the service. No file upload directory, recording or automatic save. File checks detect transfer errors, not malicious content. A recipient can keep material or record externally.

Release checks: run npm test, HTTPS integration, build, two-profile browser checks and Windows smoke. Real OS permissions, user-machine installation and removal, physical device testing, network capacity, independent review, production restore and signing are separate. Do not use sensitive customer material in this preview.
