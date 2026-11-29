import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseBundle, type RecordBundle } from './protocol.ts';

export const tokenFormat = /^[A-Za-z0-9_-]{22}$/;
let connection: DatabaseSync | undefined;

export function shareDatabase() {
  if (connection) return connection;
  if (!process.env.BERVIS_SHARE_DB && (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME)) throw Error('Short links need persistent storage.');
  const file = resolve(process.env.BERVIS_SHARE_DB || '.bervis/shared.sqlite');
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  connection = new DatabaseSync(file);
  connection.exec('PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS shares(token TEXT PRIMARY KEY, issuance TEXT NOT NULL UNIQUE, bundle TEXT NOT NULL)');
  return connection;
}

export function findShare(token: string) {
  if (!tokenFormat.test(token)) return undefined;
  const saved = shareDatabase().prepare('SELECT bundle FROM shares WHERE token=?').get(token);
  return saved ? parseBundle(JSON.parse(String(saved.bundle))) : undefined;
}

export function saveVerifiedShare(record: RecordBundle) {
  if (!record.issuance || record.invoice.mode !== 'signed') throw Error('Only signed invoices can have short links.');
  const database = shareDatabase();
  database.exec('BEGIN IMMEDIATE');
  try {
    const found = database.prepare('SELECT token,bundle FROM shares WHERE issuance=?').get(record.issuance);
    const token = found ? String(found.token) : randomBytes(16).toString('base64url');
    if (found) {
      const saved = parseBundle(JSON.parse(String(found.bundle)));
      if (JSON.stringify(saved.invoice) !== JSON.stringify(record.invoice) || (saved.payment && record.payment && saved.payment !== record.payment)) throw Error('This link already has different verified terms or a different payment.');
      if (!saved.payment && record.payment) database.prepare('UPDATE shares SET bundle=? WHERE token=?').run(JSON.stringify(record), token);
    } else database.prepare('INSERT INTO shares VALUES(?,?,?)').run(token, record.issuance, JSON.stringify(record));
    database.exec('COMMIT');
    return token;
  } catch (error) { database.exec('ROLLBACK'); throw error; }
}
