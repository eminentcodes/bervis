import { neon } from '@neondatabase/serverless';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseBundle, type RecordBundle } from './protocol.ts';

export const tokenFormat = /^[A-Za-z0-9_-]{22}$/;
let connection: DatabaseSync | undefined;

type Query = (sql: string, values: (string | null)[]) => Promise<Record<string, unknown>[]>;

export function postgresShareStore(query: Query) {
  return {
    async find(token: string) {
      const [row] = await query('SELECT issuance, invoice, payment FROM bervis_shares WHERE token = $1', [token]);
      if (!row) return undefined;
      return parseBundle({ invoice: row.invoice, issuance: row.issuance, payment: row.payment ?? undefined });
    },
    async save(record: RecordBundle & { issuance: string }) {
      const [row] = await query(`
        INSERT INTO bervis_shares (token, issuance, invoice, payment)
        VALUES ($1, $2, $3::jsonb, $4)
        ON CONFLICT (issuance) DO UPDATE
        SET payment = COALESCE(bervis_shares.payment, EXCLUDED.payment)
        WHERE bervis_shares.invoice = EXCLUDED.invoice
          AND (bervis_shares.payment IS NULL OR EXCLUDED.payment IS NULL OR bervis_shares.payment = EXCLUDED.payment)
        RETURNING token
      `, [randomBytes(16).toString('base64url'), record.issuance, JSON.stringify(record.invoice), record.payment ?? null]);
      if (typeof row?.token !== 'string') throw Error('This link already has different verified terms or a different payment.');
      return row.token;
    },
  };
}

function managedStore() {
  const url = process.env.DATABASE_URL?.trim();
  if (url) {
    const sql = neon(url);
    return postgresShareStore((statement, values) => sql.query(statement, values, { fetchOptions: { signal: AbortSignal.timeout(6500) } }));
  }
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) throw Error('Short links require a persistent DATABASE_URL on serverless hosts.');
}

function shareDatabase() {
  if (connection) return connection;
  const file = resolve(process.env.BERVIS_SHARE_DB || '.bervis/shared.sqlite');
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  connection = new DatabaseSync(file);
  connection.exec('PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS shares(token TEXT PRIMARY KEY, issuance TEXT NOT NULL UNIQUE, bundle TEXT NOT NULL)');
  return connection;
}

export async function findShare(token: string) {
  if (!tokenFormat.test(token)) return undefined;
  const remote = managedStore();
  if (remote) return remote.find(token);
  const saved = shareDatabase().prepare('SELECT bundle FROM shares WHERE token=?').get(token);
  return saved ? parseBundle(JSON.parse(String(saved.bundle))) : undefined;
}

export async function saveVerifiedShare(record: RecordBundle) {
  if (!record.issuance || record.invoice.mode !== 'signed') throw Error('Only signed invoices can have short links.');
  const remote = managedStore();
  if (remote) return remote.save({ ...record, issuance: record.issuance });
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
