# Browser screen sharing

An approved pair in an active room can request a one-way, video-only share. A request does not start capture. The other person must accept in the current tab before the presenter can open the browser source picker. Both see controls to end sharing independently of chat. Share only a window or tab intended for the recipient. A viewer can still use external recording tools.

## Scope and operations

- Use a trusted HTTPS browser or localhost. Desktop Electron permissions stay unchanged. No remote input, audio, recording service, background agent or automatic reconnect.
- Use the same single relay process as chat. The server holds temporary negotiation data in memory, bound to room, login and tab. Media uses a direct WebRTC connection. Peers can learn network addresses. No external STUN or TURN provider is configured. Some networks cannot connect. Cross-network connectivity requires separate testing.
- A request expires after 60 seconds. Either side can stop. Loss of contact expires the share. Closing a room or revoking access makes further negotiation unavailable. Standard clients close their tracks on loss of authorization. The server cannot terminate an independent connection between modified clients.
- Verify approval, refusal, stale requests, logout, room closure, video-only negotiation, browser cancellation and track shutdown. Use isolated test accounts. Real device capture and accessibility review are separate release checks.

## Reproduce the drill

Run `node --test test/shares.test.mjs` with Node 24. For the optional browser check install playwright-core 1.56.1 in a temporary directory, set NODE_PATH to its node_modules path and CHROMIUM to the Chrome executable, and run `node test/share-smoke.mjs`. The CI workflow includes the exact Linux commands.

The browser test replaces only the display source with canvas video and simulates picker cancellation. It uses two separate Chrome contexts, the real relay and WebRTC, and checks decoded video at 360px viewport width, no audio, chat refresh, viewer stop and room closure. It does not verify a physical screen, OS picker or NAT traversal.
