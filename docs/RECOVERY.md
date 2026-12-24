# Recovery drill for #5

Goal: recover the owner, member identities, license state and recent audit metadata without restoring any conversation, invitation, login session or enrollment key. This is a logical account backup for the current schema. It excludes all room history. It is not a full disk image.

## Operator procedure

1. Use a trusted host and a restricted, encrypted filesystem outside the checkout and web root. On POSIX run `umask 077`. On Windows restrict the parent directory ACL to the operator. Each destination directory must be new. The output contains password hashes, identifiers and email addresses in plaintext SQLite. Never commit or send it.
2. Run `node scripts/recovery.mjs backup /data/workspace.sqlite /secure/snapshot-01` with Node 24 and the matching server code. This reads a consistent SQLite snapshot. Check for exit 0. Store an encrypted off-host copy and record its date and trusted checksum separately. Discard incomplete output after any failure.
3. In isolation run `node scripts/recovery.mjs restore /secure/snapshot-01/workspace.sqlite /secure/drill-01`. Use only trusted backups. The restore command validates format, integrity and references and creates a fresh workspace. Check the account counts and sign in as owner with the original passphrase on a private instance. Confirm old sessions and invites are absent. Do not expose the drill to the internet.
4. Before cutover stop writes, preserve the current volume for rollback, reconcile all revocations and credential changes since the backup, and rotate enrollment keys for licenses that need new registrations. Existing members retain their license restrictions. A restore can revert password changes and revocations. Keep access private until reconciliation is complete.
5. Point the single hosted instance at the restored directory using its volume mount. Verify health, sign-in and revocation before reopening. If validation fails, stop it and remount the preserved volume. Never combine databases with another snapshot's WAL or SHM files.

## Responsibilities and limits

The operator owns encrypted storage, retention and restoration. Proposed pilot schedule: daily snapshots, seven-day retention and monthly isolated drills. No scheduler is installed. The export includes up to 30 days of audit metadata. Backups can extend effective retention. After an incident isolate the service, preserve restricted evidence, revoke affected access and review audit events before reopening.

The maintainer runs the automated drill with synthetic data. Production restore, measured capacity, external review and physical-device verification remain open. No production data is needed by CI.
