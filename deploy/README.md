# Central workspace

Run one instance behind a managed HTTPS endpoint. Restrict direct access to the backend port. Use a persistent disk per workspace. Never mount the project directory as the data disk.

On Railway, connect the repository main branch at its root. Attach a volume at /data and generate an HTTPS domain for the service. Set a private RELAY_SETUP_TOKEN using 32 random bytes encoded as hex. Keep this value in the host secret manager. Do not paste it into issues, chat, or Git. The hosted command reads RAILWAY_PUBLIC_DOMAIN, RAILWAY_VOLUME_MOUNT_PATH and PORT. For another managed edge supply RELAY_PUBLIC_ORIGIN (exact HTTPS origin without trailing slash), RELAY_VOLUME (existing persistent directory) and PORT. Only the hosted command listens beyond loopback. The Electron and local web launchers are unchanged.

Confirm /api/health returns product indus-relay. Create the central owner in a browser using the private setup value. Rotate that value after setup. Accounts and data on local desktops remain separate. In Electron use Workspace → Connect to HTTPS workspace. Open the same HTTPS URL in the phone browser and enroll with a license from the central owner. A room code is separate from an enrollment license.

Before customer use, test on separate physical devices, back up the volume and verify restoration. Keep access limited to a pilot. The app trusts the HTTPS edge and backend operator. Messages are readable by the server. IP rate limits currently share the proxy address, so configure per-client edge limits before scaling. Roll back with the previous revision and preserve the volume.

Run node --test deploy/https.test.mjs with Node 24 and OpenSSL on Linux. The temporary local TLS edge and test accounts use an isolated directory, no external DNS or infrastructure.
