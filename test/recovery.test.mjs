import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { Store } from '../server/store.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'relay-drill-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = name => join(root, name);
  const run = (mode, file, dest) => spawnSync(process.execPath,
    ['scripts/recovery.mjs', mode, path(file), path(dest)], { encoding: 'utf8' });
  return { path, run };
}

test('account recovery preserves access decisions and excludes conversations and tokens', t => {
  const { path, run } = fixture(t);
  const password = randomUUID();
  const account = name => ({ name, email: name + '@example.test', password });
  const live = new Store(path('live.sqlite'));
  try {
    const owner = live.setup(account('owner'));
    const issue = label => live.createLicense(owner.user, { label, capacity: 4, days: 1 });
    const good = issue('active'), bad = issue('revoked');
    const guest = live.register({ ...account('guest'), license: good.key });
    live.register({ ...account('former'), license: bad.key });
    live.revokeLicense(owner.user, bad.id);
    const { room, invite } = live.createRoom(owner.user, { title: 'Example' });
    live.join(guest.user, { invite });
    live.decision(owner.user, room.id, { action: 'approve', userId: guest.user.id });
    live.send(owner.user, room.id, { nonce: randomUUID(), body: 'Private sample' });
    live.createRoom(owner.user, { title: 'Outstanding invitation' });
    live.run("INSERT INTO audit(action,created) VALUES('obsolete',1)");
    const backup = run('backup', 'live.sqlite', 'snapshot');
    assert.equal(backup.status, 0, backup.stderr);
    assert.notEqual(run('backup', 'live.sqlite', 'snapshot').status, 0);
    const restore = run('restore', 'snapshot/workspace.sqlite', 'recovered');
    assert.equal(restore.status, 0, restore.stderr);
    for (const dir of ['snapshot', 'recovered']) {
      const copy = new Store(path(dir + '/workspace.sqlite'));
      try {
        for (const table of ['auth_sessions', 'rooms', 'participants', 'messages']) {
          assert.equal(copy.get('SELECT count(*) AS n FROM ' + table).n, 0);
        }
        assert.equal(copy.auth(owner.token), null);
        assert.equal(copy.get("SELECT id FROM audit WHERE action='obsolete'"), undefined);
        assert.ok(copy.get("SELECT id FROM audit WHERE action='license_revoked'"));
        assert.equal(copy.login(account('owner')).user.id, owner.user.id);
        assert.equal(copy.login(account('guest')).user.id, guest.user.id);
        assert.throws(() => copy.login(account('former')), /inactive/);
        assert.throws(() => copy.register({ ...account('another'), license: good.key }), /license/);
      } finally { copy.close(); }
    }
    assert.equal(live.auth(owner.token).id, owner.user.id);
    assert.equal(live.get('SELECT count(*) AS n FROM messages').n, 1);
  } finally { live.close(); }
});

test('missing, uninitialized and non-snapshot sources fail without publishing output', t => {
  const { path, run } = fixture(t);
  assert.notEqual(run('backup', 'missing', 'out').status, 0);
  assert.equal(existsSync(path('missing')), false);
  const live = new Store(path('live.sqlite'));
  try {
    assert.notEqual(run('backup', 'live.sqlite', 'out').status, 0);
    live.setup({ name: 'owner', email: 'owner@example.test', password: randomUUID() });
    assert.notEqual(run('restore', 'live.sqlite', 'out').status, 0);
    assert.equal(existsSync(path('out')), false);
  } finally { live.close(); }
});
