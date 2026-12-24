import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { Store } from '../server/store.mjs';

const [mode, source, directory, ...extra] = process.argv.slice(2);
if (!['backup', 'restore'].includes(mode) || !source || !directory || extra.length) {
  throw new Error('Usage: node scripts/recovery.mjs backup|restore SOURCE NEW_DIRECTORY');
}
if (process.platform !== 'win32') process.umask(0o077);
const input = new DatabaseSync(source, { readOnly: true });
const version = 1;
function validate(db) {
  if (db.prepare('PRAGMA quick_check').get().quick_check !== 'ok' ||
      db.prepare('PRAGMA foreign_key_check').get() ||
      db.prepare("SELECT count(*) AS n FROM users WHERE role='admin'").get().n !== 1) {
    throw new Error('Expected an intact workspace with exactly one owner');
  }
}

try {
  input.exec('PRAGMA trusted_schema=OFF; BEGIN');
  validate(input);
  if (mode === 'restore' &&
      input.prepare('SELECT version FROM relay_account_snapshot').get()?.version !== version) {
    throw new Error('Unsupported snapshot');
  }
  mkdirSync(directory, { mode: 0o700 });
  const stage = join(directory, 'partial.sqlite');
  const output = new Store(stage);
  try {
    output.tx(() => {
      // Copy only durable fields. No original enrollment secrets survive recovery.
      for (const row of input.prepare('SELECT id,label,capacity,used,created,expires,revoked FROM licenses').iterate()) {
        output.run('INSERT INTO licenses VALUES(?,?,?,?,?,?,?,?)',
          row.id, row.label, randomBytes(32).toString('hex'), row.capacity,
          row.used, row.created, row.expires, row.revoked);
      }
      for (const row of input.prepare('SELECT id,name,email,password_hash,role,license_id,created FROM users').iterate()) {
        output.run('INSERT INTO users VALUES(?,?,?,?,?,?,?)', row.id, row.name, row.email,
          row.password_hash, row.role, row.license_id, row.created);
      }
      const cutoff = Date.now() - 30 * 86400000;
      for (const row of input.prepare('SELECT id,action,actor,subject,created FROM audit WHERE created>=?').iterate(cutoff)) {
        output.run('INSERT INTO audit VALUES(?,?,?,?,?)', row.id, row.action, row.actor, row.subject, row.created);
      }
      if (mode === 'backup') {
        output.run('CREATE TABLE relay_account_snapshot(version INTEGER NOT NULL)');
        output.run('INSERT INTO relay_account_snapshot VALUES(?)', version);
      } else {
        output.audit('workspace_restored');
      }
      validate(output.db);
    });
    if (output.get('PRAGMA journal_mode=DELETE').journal_mode !== 'delete') {
      throw new Error('Could not consolidate output database');
    }
  } finally {
    output.close();
  }
  renameSync(stage, join(directory, 'workspace.sqlite'));
  console.log(mode + ' complete');
} finally {
  input.close();
}
