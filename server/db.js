import pg from 'pg'
import { DEMO_PARTICIPANTS } from '../src/shared/eventData.js'
import { DEMO_OFFICERS } from '../src/shared/officers.js'
import { createDefaultSettings } from '../src/shared/displaySettings.js'
import { createId, hashPassword } from './auth.js'

const { Pool } = pg

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : undefined,
  max: 10,
})

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS participants (
    registration_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    nik TEXT NOT NULL,
    division TEXT NOT NULL DEFAULT '',
    family_total INTEGER NOT NULL DEFAULT 1,
    qr_token TEXT NOT NULL DEFAULT '',
    ticket_type TEXT NOT NULL DEFAULT 'biru'
  );

  CREATE TABLE IF NOT EXISTS attendance (
    registration_id TEXT PRIMARY KEY REFERENCES participants(registration_id) ON DELETE CASCADE,
    time TEXT NOT NULL,
    gate INTEGER,
    officer_name TEXT NOT NULL DEFAULT '',
    checked_in_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  CREATE TABLE IF NOT EXISTS officers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    gate INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_sessions (
    token TEXT PRIMARY KEY,
    admin_id TEXT NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL
  );

  CREATE TABLE IF NOT EXISTS officer_sessions (
    token TEXT PRIMARY KEY,
    officer_id TEXT NOT NULL REFERENCES officers(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL
  );

  CREATE INDEX IF NOT EXISTS attendance_gate_idx ON attendance (gate);
`

const MIGRATIONS = [
  "ALTER TABLE participants ADD COLUMN IF NOT EXISTS ticket_type TEXT NOT NULL DEFAULT 'biru'",
]

export function toParticipant(row) {
  return {
    registrationId: row.registration_id,
    name: row.name,
    nik: row.nik,
    division: row.division,
    familyTotal: row.family_total,
    qrToken: row.qr_token,
    ticketType: row.ticket_type === 'hijau' ? 'hijau' : 'biru',
  }
}

export function toAttendance(row) {
  return {
    time: row.time,
    gate: row.gate,
    officerName: row.officer_name,
    checkedInAt:
      row.checked_in_at instanceof Date ? row.checked_in_at.toISOString() : row.checked_in_at,
  }
}

export function toOfficer(row) {
  return { id: row.id, name: row.name, username: row.username, gate: row.gate }
}

export async function getAttendanceMap() {
  const { rows } = await pool.query('SELECT * FROM attendance')
  const map = {}
  for (const row of rows) map[row.registration_id] = toAttendance(row)
  return map
}

export async function getSettings() {
  const { rows } = await pool.query('SELECT key, value FROM app_settings')
  const settings = {}
  for (const row of rows) settings[row.key] = row.value
  return settings
}

async function seedParticipants() {
  for (const item of DEMO_PARTICIPANTS) {
    await pool.query(
      `INSERT INTO participants (registration_id, name, nik, division, family_total, qr_token, ticket_type)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT DO NOTHING`,
      [
        item.registrationId,
        item.name,
        item.nik,
        item.division,
        item.familyTotal ?? 1,
        item.qrToken,
        item.ticketType === 'hijau' ? 'hijau' : 'biru',
      ],
    )
  }
}

async function seedOfficers() {
  for (const officer of DEMO_OFFICERS) {
    await pool.query(
      `INSERT INTO officers (id, name, username, password_hash, gate)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT DO NOTHING`,
      [officer.id, officer.name, officer.username, hashPassword(officer.password), officer.gate],
    )
  }
}

export async function resetDemoParticipants() {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query('DELETE FROM attendance')
    await client.query('DELETE FROM participants')
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
  await seedParticipants()
}

export async function initDb() {
  await pool.query(SCHEMA)
  for (const statement of MIGRATIONS) {
    await pool.query(statement)
  }

  // Data contoh hanya diisi bila diminta eksplisit (SEED_DEMO=true).
  if (process.env.SEED_DEMO === 'true') {
    const participants = await pool.query('SELECT COUNT(*)::int AS count FROM participants')
    if (participants.rows[0].count === 0) await seedParticipants()

    const officers = await pool.query('SELECT COUNT(*)::int AS count FROM officers')
    if (officers.rows[0].count === 0) await seedOfficers()
  }

  if (process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD) {
    const admins = await pool.query('SELECT COUNT(*)::int AS count FROM admin_users')
    if (admins.rows[0].count === 0) {
      await pool.query(
        'INSERT INTO admin_users (id, username, password_hash) VALUES ($1, $2, $3)',
        [
          createId('adm'),
          process.env.ADMIN_USERNAME.trim(),
          hashPassword(process.env.ADMIN_PASSWORD),
        ],
      )
    }
  }

  const displaySettings = await pool.query(
    "SELECT 1 FROM app_settings WHERE key = 'display'",
  )
  if (displaySettings.rowCount === 0) {
    await pool.query(
      "INSERT INTO app_settings (key, value) VALUES ('display', $1::jsonb) ON CONFLICT DO NOTHING",
      [JSON.stringify(createDefaultSettings())],
    )
  }
}
