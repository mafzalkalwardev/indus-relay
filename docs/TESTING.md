## Controller Edition 0.5.0

1. Open the same HTTPS workspace in Windows and on your phone using different accounts. Windows users can select Workspace → Connect to HTTPS workspace. Create or join a session and approve the member.
2. On the phone select Request to send prompts. On the PC select Allow prompts. The phone enters the controller. Exit focus returns to the chat layout. The PC can use Focus view or Presenter → Show presenter window in the desktop client.
3. Start with Send prompt. Turn on Live typing to share edits automatically after a short pause. Your current draft is shared when you enable it. Clear display erases the draft and remote prompt. Dictate uses browser speech recognition where supported and pauses live typing. Review and send. If unavailable, turn off live typing and use the keyboard microphone.
4. On the PC turn on Follow sender formatting. Change colour, size (18–80 px), opacity (70–100%) and text position from the phone. Turn following off to return to local controls. Positioning stays inside the visible display. Only the PC can move, open or pin the native window. Disconnect prompts or Stop prompts ends delivery.
5. Under Devices, an owner can check open sessions and end one after confirmation. Ending clears session messages. Use Refresh to update the list. Receiving recently means a registered receiver contacted the service in the last 15 seconds.

### Optional managed receivers

Standard accounts work without device assignment. Assign device immediately restricts prompt reception for that account to activated profiles. Choose an existing email, name and lifetime. Privately give the one-time code to the assigned user. On the receiving PC, sign in to the same workspace, choose Devices → Activate here and paste the code. Return to Sessions for approval. Device codes are independent of account enrollment keys and do not replace sign-in or room approval.

Registration uses a random HttpOnly cookie for the browser profile, not a hardware ID. Clearing cookies or changing profile requires a new code. Rotating invalidates the old credential. Revoking or expiry blocks that registration on the next prompt check. The account remains managed even if all registrations expire. Issue another code to restore access. Account-only recovery snapshots do not preserve the device registry. Before opening a restored server to users, reassign managed accounts or restore the complete database.

## Windows desktop 0.4.1 with server 0.4.0

Choose Workspace → Connect to HTTPS workspace on the PC. Open that same address on the phone with a separate account. Follow the approval steps below. On the receiving PC choose Presenter → Show presenter window. Drag its Windows title bar to move it. Choose Always on top to pin or unpin. Adjust size and opacity (70–100%) locally.

Hide closes the extra view and leaves the approved RELAY panel receiving. Reopen from Presenter to see the latest prompt with default settings. Disconnect prompts ends prompt delivery on both sides while preserving chat. Switching rooms or ending the session closes the view. The ordinary window can appear in recordings and screen shares. The sender cannot open or pin it.

## Presenter prompts in 0.4.0

1. Open the same server on two devices with different accounts. The host creates a room, the member requests to join with the invite and the host approves. Keep both devices in the active room.
2. On the phone select **Request to send prompts**. On the PC check the sender name, decline once, then repeat and choose **Allow prompts**.
3. Type or dictate with your phone keyboard, review the draft and select **Send prompt**. Confirm that the PC displays the same text inside RELAY. The receipt means the foreground receiver updated the panel. It cannot prove someone read it.
4. Adjust size, alignment and theme on the PC. Send a replacement, then choose **Clear display**. Try **Stop prompts** from either side. A fresh request and approval are required to restart.
5. Close one device for more than 15 seconds. Check the other returns to idle. If another tab is busy, close that tab and wait for expiry. A pending request expires after one minute.

The service holds the latest prompt in memory, separate from chat. Prompts use HTTPS in production and are readable by the server. Keep sensitive data out of prompts. Keyboard dictation depends on the phone and its privacy settings.

# INDUS RELAY 0.3.1 pilot

## Which screen do you want to see?

Open the same approved room in the foreground on both devices. Use one tab per person.

- To see the other PC, click **Request screen**. The presenter clicks **Allow request**, then **Choose screen**, and selects a window in the system picker. Either person can stop. Approval alone does not start capture.
- To present your own PC, click **Share screen**. After the other person clicks **Accept screen**, click **Choose screen** on your own PC.
- If the status still says waiting for the room to open, the other browser has not acknowledged the request. Check the selected room and refresh both clients. A received request is a browser acknowledgement, not proof someone read it. A request expires in one minute. If you see the local preview but no remote video, try the same Wi-Fi. In production direct connectivity depends on the network unless a TURN server is configured.

## One Windows PC without hosted credentials

Install the preview from the verified CI artifact. Launch the local workspace. For a fresh local database use the first-run token to create a local owner account. Workspace → Owner setup token can reopen the prompt before setup. Existing local accounts are preserved. Select Workspace → Copy local workspace address, then paste the loopback URL into a Chrome private window on the same PC. Keep the desktop app running. This address changes after restart. Enroll the browser as device B below. For two browser profiles, use this address in both and sign into the first profile with the local owner. Some cameras support only one app at a time.

## Two devices or two profiles

Use two separate accounts on the same trusted, non-guest Wi-Fi. Start with Chrome or Edge on a laptop and Chrome on Android. A second browser profile works for a single-computer dry run. Connect headphones to prevent feedback.

1. Use the same HTTPS workspace on both devices. Windows starts in an independent local database. Use Workspace → Connect to HTTPS workspace and enter only the trusted origin. Changing workspaces ends calls. Never enter a hosted password into an unfamiliar workspace.
2. Sign in as the existing owner. Issue a short-lived license with capacity one under Licenses. On device B choose Enroll and use it with a different email and passphrase. If the workspace already shows Sign in, setup tokens cannot reset it.
3. On A start a session and copy the invitation. Join on B. Before approval verify that no collaboration controls are available. Approve B on A, then exchange messages in both directions.
4. Send a small non-sensitive text file. First decline, then send again and accept. Verify the file name, size and contents using Save file. Nothing should download before Save. Choose Done after saving. One file per transfer, up to 10 MiB, supported types listed by the picker. Only accept files from a trusted person. Never open unexpected files.
5. Try a voice call. Accept, allow the microphone on both sides, verify two-way sound and mute. Hang up. Repeat with video and verify camera pause, device indicators and hang-up. A second permission prompt may come from the OS.
6. Request screen sharing. After acceptance, choose one harmless window. Check readability, send a chat message and stop from B. Repeat and close the session. Verify camera and capture indicators turn off. No keyboard, clipboard or mouse control.
7. During a video call, start a screen share and transfer a sample file. Confirm the file arrives and stop sharing while the call stays active. Check the call's Direct connection or Relayed connection label where supported. End the session to release all devices.
8. Repeat on different networks only after the same-network check. If chat works but media fails, try the same Wi-Fi with client isolation disabled by the network operator. No external STUN or TURN service is configured. Direct connections may reveal network addresses. Keep the app open and in the foreground. Network loss or permission denial requires a new request.

## Release scope

Single-instance pilot. One call, one file transfer and one screen share may run together. Each requires its own acceptance and has separate stop controls. Calls, screen video and file bytes travel peer to peer. Temporary connection descriptions and file name, length and digest pass through the service. No file upload directory, recording or automatic save. File checks detect transfer errors, not malicious content. A recipient can keep material or record externally.

Release checks: run npm test, HTTPS integration, build, two-profile browser checks and Windows smoke. Real OS permissions, user-machine installation and removal, physical device testing, network capacity, independent review, production restore and signing are separate. Do not use sensitive customer material in this preview.

## Optional managed relay

Without relay settings connections stay direct. For an operator-managed coturn service with REST credentials set RELAY_TURN_URLS to comma-separated turn: or turns: URLs and RELAY_TURN_SECRET to the matching private shared secret (at least 32 characters) in the server secret manager. Never publish the secret. RELAY_TURN_ONLY=true forces relaying for validation. Omit it for normal ICE selection. Only accepted participants can request temporary credentials, valid for an hour. Limit allocations and bandwidth at the provider. Reconnect long calls if the allocation expires. A relay sees network metadata and carries encrypted media or data. No hosted TURN account is provisioned by this repository. CI uses a disposable, separate server and synthetic devices.
