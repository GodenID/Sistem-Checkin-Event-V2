import { randomBytes } from 'node:crypto'
import { Router } from 'express'
import { createId, hashPassword, verifyPassword } from './auth.js'
import {
  getAttendanceMap,
  getSettings,
  pool,
  toAttendance,
  toOfficer,
  toParticipant,
} from './db.js'

const MAX_LOGIN_ATTEMPTS = 5
const LOGIN_LOCK_MS = 2 * 60 * 1000
const loginAttempts = new Map()

function clientIp(req) {
  const forwarded = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim()
  return forwarded || req.ip || req.socket?.remoteAddress || 'unknown'
}

function attemptKey(scope, req, username) {
  return `${scope}|${clientIp(req)}|${String(username ?? '').trim().toLowerCase()}`
}

function checkLoginLock(key) {
  const record = loginAttempts.get(key)
  if (!record) return { locked: false }
  if (record.lockedUntil && record.lockedUntil > Date.now()) {
    return { locked: true, retryAfter: Math.ceil((record.lockedUntil - Date.now()) / 1000) }
  }
  if (record.lockedUntil) loginAttempts.delete(key)
  return { locked: false }
}

function registerLoginFailure(key) {
  const record = loginAttempts.get(key) ?? { failures: 0, lockedUntil: 0 }
  record.failures += 1
  if (record.failures >= MAX_LOGIN_ATTEMPTS) {
    record.lockedUntil = Date.now() + LOGIN_LOCK_MS
    record.failures = 0
  }
  loginAttempts.set(key, record)
  return record
}

function clearLoginAttempts(key) {
  loginAttempts.delete(key)
}

function lockResponse(res, retryAfter) {
  return res.status(429).json({
    error: `Terlalu banyak percobaan. Coba lagi dalam ${retryAfter} detik.`,
    retryAfter,
  })
}

function normalizeGate(value) {
  const gate = Number(value)
  return Number.isInteger(gate) && gate >= 1 && gate <= 6 ? gate : null
}

function currentTime() {
  const timeZone = process.env.APP_TIMEZONE || 'Asia/Jakarta'
  const parts = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  }).formatToParts(new Date())
  const hour = parts.find((part) => part.type === 'hour')?.value ?? '00'
  const minute = parts.find((part) => part.type === 'minute')?.value ?? '00'
  return `${hour}:${minute}`
}

export function createApiRouter({ broadcast }) {
  const router = Router()

  async function getAdminSession(req) {
    const header = String(req.headers.authorization ?? '')
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
    if (!token) return null
    const { rows } = await pool.query(
      `SELECT s.token, u.id, u.username, u.password_hash
       FROM admin_sessions s
       JOIN admin_users u ON u.id = s.admin_id
       WHERE s.token = $1 AND s.expires_at > now()`,
      [token],
    )
    return rows[0] ?? null
  }

  async function requireAdmin(req, res, next) {
    try {
      const session = await getAdminSession(req)
      if (!session) {
        return res.status(401).json({ error: 'Sesi admin tidak valid atau kedaluwarsa' })
      }
      req.admin = {
        id: session.id,
        username: session.username,
        passwordHash: session.password_hash,
        token: session.token,
      }
      next()
    } catch (error) {
      next(error)
    }
  }

  async function requireOfficer(req, res, next) {
    try {
      const header = String(req.headers.authorization ?? '')
      const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
      if (!token) return res.status(401).json({ error: 'Login petugas diperlukan' })

      const { rows } = await pool.query(
        `SELECT s.token, o.id, o.name, o.username, o.gate
         FROM officer_sessions s
         JOIN officers o ON o.id = s.officer_id
         WHERE s.token = $1 AND s.expires_at > now()`,
        [token],
      )
      if (rows.length === 0) {
        return res.status(401).json({ error: 'Sesi petugas tidak valid atau kedaluwarsa' })
      }
      req.officer = { ...toOfficer(rows[0]), token }
      next()
    } catch (error) {
      next(error)
    }
  }

  router.post('/admin/login', async (req, res, next) => {
    try {
      const username = String(req.body?.username ?? '').trim()
      const password = String(req.body?.password ?? '')
      if (!username || !password) {
        return res.status(400).json({ error: 'Username dan password admin wajib diisi' })
      }

      const attempt = attemptKey('admin', req, username)
      const lock = checkLoginLock(attempt)
      if (lock.locked) return lockResponse(res, lock.retryAfter)

      const { rows } = await pool.query(
        'SELECT * FROM admin_users WHERE lower(username) = lower($1) LIMIT 1',
        [username],
      )
      const admin = rows[0]
      if (!admin || !verifyPassword(password, admin.password_hash)) {
        registerLoginFailure(attempt)
        return res.status(401).json({ error: 'Username atau password admin salah' })
      }

      clearLoginAttempts(attempt)
      await pool.query('DELETE FROM admin_sessions WHERE expires_at < now()')
      const token = randomBytes(32).toString('hex')
      const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000)
      await pool.query(
        'INSERT INTO admin_sessions (token, admin_id, expires_at) VALUES ($1, $2, $3)',
        [token, admin.id, expiresAt],
      )
      res.json({ token, admin: { username: admin.username } })
    } catch (error) {
      next(error)
    }
  })

  router.get('/admin/me', requireAdmin, (req, res) => {
    res.json({ admin: { username: req.admin.username } })
  })

  router.post('/admin/unlock-login', requireAdmin, (req, res) => {
    const username = String(req.body?.username ?? '').trim().toLowerCase()
    let removed = 0
    for (const key of [...loginAttempts.keys()]) {
      const keyUsername = key.split('|').slice(2).join('|')
      if (!username || keyUsername === username) {
        loginAttempts.delete(key)
        removed += 1
      }
    }
    res.json({ ok: true, removed })
  })

  router.post('/admin/bulk-delete', requireAdmin, async (req, res, next) => {
    try {
      const raw = Array.isArray(req.body?.identifiers)
        ? req.body.identifiers
        : String(req.body?.identifiers ?? '').split(/[\s,;]+/)
      const targets = [...new Set(
        raw.map((value) => String(value ?? '').trim().toLowerCase()).filter(Boolean),
      )]

      if (targets.length === 0) {
        return res.status(400).json({ error: 'Masukkan minimal satu Registration ID atau NIK.' })
      }
      if (targets.length > 3000) {
        return res.status(400).json({ error: 'Maksimal 3000 ID dalam satu kali hapus.' })
      }

      const password = String(req.body?.password ?? '')
      const attempt = attemptKey('bulk-delete', req, req.admin.username)
      const lock = checkLoginLock(attempt)
      if (lock.locked) return lockResponse(res, lock.retryAfter)

      if (!password || !verifyPassword(password, req.admin.passwordHash)) {
        registerLoginFailure(attempt)
        return res.status(403).json({ error: 'Password admin salah. Tidak ada data yang dihapus.' })
      }

      const found = await pool.query(
        `SELECT registration_id, nik, qr_token FROM participants
         WHERE lower(registration_id) = ANY($1::text[])
            OR lower(nik) = ANY($1::text[])
            OR lower(qr_token) = ANY($1::text[])`,
        [targets],
      )
      const ids = found.rows.map((row) => row.registration_id)
      const matchedKeys = new Set()
      for (const row of found.rows) {
        matchedKeys.add(String(row.registration_id ?? '').toLowerCase())
        matchedKeys.add(String(row.nik ?? '').toLowerCase())
        matchedKeys.add(String(row.qr_token ?? '').toLowerCase())
      }
      const unmatched = targets.filter((target) => !matchedKeys.has(target))

      let attendanceRemoved = 0
      if (ids.length > 0) {
        const attendance = await pool.query(
          'SELECT COUNT(*)::int AS count FROM attendance WHERE registration_id = ANY($1::text[])',
          [ids],
        )
        attendanceRemoved = attendance.rows[0].count

        const client = await pool.connect()
        try {
          await client.query('BEGIN')
          await client.query('DELETE FROM participants WHERE registration_id = ANY($1::text[])', [ids])
          await client.query('COMMIT')
        } catch (error) {
          await client.query('ROLLBACK')
          throw error
        } finally {
          client.release()
        }
      }

      clearLoginAttempts(attempt)
      broadcast(['participants', 'attendance'])
      res.json({
        ok: true,
        deleted: ids.length,
        attendanceRemoved,
        deletedIds: ids,
        unmatched,
      })
    } catch (error) {
      next(error)
    }
  })

  router.post('/admin/wipe', requireAdmin, async (req, res, next) => {
    try {
      const password = String(req.body?.password ?? '')
      const attempt = attemptKey('wipe', req, req.admin.username)
      const lock = checkLoginLock(attempt)
      if (lock.locked) return lockResponse(res, lock.retryAfter)

      if (!password || !verifyPassword(password, req.admin.passwordHash)) {
        registerLoginFailure(attempt)
        return res.status(403).json({ error: 'Password admin salah. Data tidak dihapus.' })
      }

      clearLoginAttempts(attempt)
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

      broadcast(['participants', 'attendance'])
      res.json({ ok: true })
    } catch (error) {
      next(error)
    }
  })

  router.post('/admin/logout', requireAdmin, async (req, res, next) => {
    try {
      await pool.query('DELETE FROM admin_sessions WHERE token = $1', [req.admin.token])
      res.json({ ok: true })
    } catch (error) {
      next(error)
    }
  })

  router.get('/state', async (req, res, next) => {
    try {
      const [admin, participants, attendance, officers, settings] = await Promise.all([
        getAdminSession(req),
        pool.query('SELECT * FROM participants ORDER BY registration_id'),
        getAttendanceMap(),
        pool.query('SELECT id, name, username, gate FROM officers ORDER BY name'),
        getSettings(),
      ])

      if (!admin) {
        // Public pages (display/pass) only need limited fields.
        return res.json({
          participants: participants.rows.map((row) => ({
            registrationId: row.registration_id,
            name: row.name,
            division: row.division,
            familyTotal: row.family_total,
            ticketType: row.ticket_type === 'hijau' ? 'hijau' : 'biru',
          })),
          attendance: Object.fromEntries(
            Object.entries(attendance).map(([id, entry]) => [
              id,
              { time: entry.time, gate: entry.gate, checkedInAt: entry.checkedInAt },
            ]),
          ),
          officers: [],
          settings: settings.display ?? null,
        })
      }

      res.json({
        participants: participants.rows.map(toParticipant),
        attendance,
        officers: officers.rows.map(toOfficer),
        settings: settings.display ?? null,
      })
    } catch (error) {
      next(error)
    }
  })

  router.post('/participants/pass', async (req, res, next) => {
    try {
      const nik = String(req.body?.nik ?? '').trim().toLowerCase()
      if (!nik) return res.status(400).json({ error: 'NIK wajib diisi' })

      const { rows } = await pool.query(
        'SELECT * FROM participants WHERE lower(nik) = $1 LIMIT 1',
        [nik],
      )
      if (rows.length === 0) return res.status(404).json({ error: 'NIK tidak terdaftar' })

      const attendance = await pool.query(
        'SELECT * FROM attendance WHERE registration_id = $1',
        [rows[0].registration_id],
      )
      res.json({
        participant: toParticipant(rows[0]),
        attendanceEntry: attendance.rows[0] ? toAttendance(attendance.rows[0]) : null,
      })
    } catch (error) {
      next(error)
    }
  })

  router.get('/sound', async (req, res, next) => {
    try {
      const { rows } = await pool.query("SELECT value FROM app_settings WHERE key = 'sound'")
      res.json(rows[0]?.value ?? null)
    } catch (error) {
      next(error)
    }
  })

  router.put('/sound', requireAdmin, async (req, res, next) => {
    try {
      const source = String(req.body?.source ?? '')
      const name = String(req.body?.name ?? '').slice(0, 200)
      if (!source.startsWith('data:audio/')) {
        return res.status(400).json({ error: 'Format suara tidak valid' })
      }
      if (source.length > 3_000_000) {
        return res.status(413).json({ error: 'Ukuran suara terlalu besar' })
      }
      const value = { source, name }
      await pool.query(
        `INSERT INTO app_settings (key, value) VALUES ('sound', $1::jsonb)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
        [JSON.stringify(value)],
      )
      broadcast(['sound'])
      res.json({ ok: true, name })
    } catch (error) {
      next(error)
    }
  })

  router.delete('/sound', requireAdmin, async (req, res, next) => {
    try {
      await pool.query("DELETE FROM app_settings WHERE key = 'sound'")
      broadcast(['sound'])
      res.json({ ok: true })
    } catch (error) {
      next(error)
    }
  })

  router.put('/participants', requireAdmin, async (req, res, next) => {
    const participants = req.body?.participants
    if (!Array.isArray(participants)) {
      return res.status(400).json({ error: 'participants harus berupa array' })
    }

    const client = await pool.connect()
    try {
      await client.query('BEGIN')

      // Never delete existing participants/attendance from this endpoint.
      // Upsert only; full wipe requires the password-protected /api/admin/wipe endpoint.
      for (const item of participants) {
        const registrationId = String(item?.registrationId ?? '').trim()
        const name = String(item?.name ?? '').trim()
        const nik = String(item?.nik ?? '').trim()
        if (!registrationId || !name || !nik) continue
        const familyTotal = Math.max(1, Number.parseInt(item?.familyTotal, 10) || 1)
        const ticketType = String(item?.ticketType ?? '').toLowerCase() === 'hijau' ? 'hijau' : 'biru'
        await client.query(
          `INSERT INTO participants (registration_id, name, nik, division, family_total, qr_token, ticket_type)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (registration_id) DO UPDATE SET
             name = EXCLUDED.name,
             nik = EXCLUDED.nik,
             division = EXCLUDED.division,
             family_total = EXCLUDED.family_total,
             qr_token = EXCLUDED.qr_token,
             ticket_type = EXCLUDED.ticket_type`,
          [
            registrationId,
            name,
            nik,
            String(item?.division ?? ''),
            familyTotal,
            String(item?.qrToken ?? ''),
            ticketType,
          ],
        )
      }

      await client.query('COMMIT')
      broadcast(['participants'])
      res.json({ ok: true })
    } catch (error) {
      await client.query('ROLLBACK')
      next(error)
    } finally {
      client.release()
    }
  })

  router.delete('/participants/:registrationId', requireAdmin, async (req, res, next) => {
    try {
      await pool.query('DELETE FROM participants WHERE registration_id = $1', [
        req.params.registrationId,
      ])
      broadcast(['participants', 'attendance'])
      res.json({ ok: true })
    } catch (error) {
      next(error)
    }
  })

  router.post('/officers/lookup', requireOfficer, async (req, res, next) => {
    try {
      const code = String(req.body?.code ?? '').trim().toLowerCase()
      if (!code) return res.status(400).json({ error: 'Kode wajib diisi' })

      const found = await pool.query(
        `SELECT * FROM participants
         WHERE lower(qr_token) = $1 OR lower(registration_id) = $1 OR lower(nik) = $1
         ORDER BY CASE
           WHEN lower(qr_token) = $1 THEN 0
           WHEN lower(registration_id) = $1 THEN 1
           ELSE 2
         END
         LIMIT 1`,
        [code],
      )
      if (found.rowCount === 0) {
        return res.status(404).json({ error: 'Peserta tidak ditemukan' })
      }

      const row = found.rows[0]
      const attendance = await pool.query(
        'SELECT * FROM attendance WHERE registration_id = $1',
        [row.registration_id],
      )
      res.json({
        participant: {
          registrationId: row.registration_id,
          name: row.name,
          nik: row.nik,
          division: row.division,
          familyTotal: row.family_total,
        },
        entry: attendance.rows[0] ? toAttendance(attendance.rows[0]) : null,
      })
    } catch (error) {
      next(error)
    }
  })

  router.post('/checkin', requireOfficer, async (req, res, next) => {
    try {
      const code = String(req.body?.code ?? '').trim().toLowerCase()
      if (!code) return res.status(400).json({ error: 'Kode QR wajib diisi' })

      const found = await pool.query(
        `SELECT * FROM participants
         WHERE lower(qr_token) = $1 OR lower(registration_id) = $1 OR lower(nik) = $1
         ORDER BY CASE
           WHEN lower(qr_token) = $1 THEN 0
           WHEN lower(registration_id) = $1 THEN 1
           ELSE 2
         END
         LIMIT 1`,
        [code],
      )
      if (found.rowCount === 0) {
        return res.status(404).json({ error: 'Peserta tidak ditemukan' })
      }

      const participant = found.rows[0]
      const inserted = await pool.query(
        `INSERT INTO attendance (registration_id, time, gate, officer_name)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (registration_id) DO NOTHING
         RETURNING *`,
        [participant.registration_id, currentTime(), req.officer.gate, req.officer.name],
      )

      if (inserted.rowCount === 0) {
        const existing = await pool.query(
          'SELECT * FROM attendance WHERE registration_id = $1',
          [participant.registration_id],
        )
        return res.status(409).json({
          error: 'QR sudah terpakai',
          entry: toAttendance(existing.rows[0]),
          participant: toParticipant(participant),
        })
      }

      const attendance = await getAttendanceMap()
      broadcast(['attendance'])
      res.json({
        participant: toParticipant(participant),
        entry: toAttendance(inserted.rows[0]),
        attendance,
      })
    } catch (error) {
      next(error)
    }
  })

  router.put('/attendance/:registrationId', requireAdmin, async (req, res, next) => {
    try {
      const registrationId = String(req.params.registrationId ?? '').trim()
      if (!registrationId) return res.status(400).json({ error: 'Registration ID wajib diisi' })

      const gate = req.body?.gate == null ? null : normalizeGate(req.body.gate)
      const officerName = String(req.body?.officerName ?? '').slice(0, 120)
      const time = currentTime()

      const inserted = await pool.query(
        `INSERT INTO attendance (registration_id, time, gate, officer_name)
         SELECT $1, $2, $3, $4
         WHERE EXISTS (SELECT 1 FROM participants WHERE registration_id = $1)
         ON CONFLICT (registration_id) DO NOTHING
         RETURNING *`,
        [registrationId, time, gate, officerName],
      )

      if (inserted.rowCount === 0) {
        const existing = await pool.query(
          'SELECT * FROM attendance WHERE registration_id = $1',
          [registrationId],
        )
        if (existing.rowCount === 0) {
          return res.status(404).json({ error: 'Peserta tidak ditemukan' })
        }
        return res.status(409).json({
          error: 'QR sudah terpakai',
          entry: toAttendance(existing.rows[0]),
        })
      }

      const attendance = await getAttendanceMap()
      broadcast(['attendance'])
      res.json({ entry: toAttendance(inserted.rows[0]), attendance })
    } catch (error) {
      next(error)
    }
  })

  router.delete('/attendance/:registrationId', requireAdmin, async (req, res, next) => {
    try {
      const registrationId = String(req.params.registrationId ?? '').trim()
      await pool.query('DELETE FROM attendance WHERE registration_id = $1', [registrationId])
      const attendance = await getAttendanceMap()
      broadcast(['attendance'])
      res.json({ attendance })
    } catch (error) {
      next(error)
    }
  })

  router.post('/officers/login', async (req, res, next) => {
    try {
      const username = String(req.body?.username ?? '').trim()
      const password = String(req.body?.password ?? '')
      if (!username || !password) {
        return res.status(400).json({ error: 'Username dan password wajib diisi' })
      }

      const attempt = attemptKey('officer', req, username)
      const lock = checkLoginLock(attempt)
      if (lock.locked) return lockResponse(res, lock.retryAfter)

      const { rows } = await pool.query(
        'SELECT * FROM officers WHERE lower(username) = lower($1) LIMIT 1',
        [username],
      )
      const officer = rows[0]
      if (!officer || !verifyPassword(password, officer.password_hash)) {
        registerLoginFailure(attempt)
        return res.status(401).json({ error: 'Username atau password salah' })
      }

      clearLoginAttempts(attempt)
      await pool.query('DELETE FROM officer_sessions WHERE expires_at < now()')
      const sessionToken = randomBytes(32).toString('hex')
      const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000)
      await pool.query(
        'INSERT INTO officer_sessions (token, officer_id, expires_at) VALUES ($1, $2, $3)',
        [sessionToken, officer.id, expiresAt],
      )
      res.json({ token: sessionToken, officer: toOfficer(officer) })
    } catch (error) {
      next(error)
    }
  })

  router.get('/officers/me', requireOfficer, (req, res) => {
    res.json({ officer: { id: req.officer.id, name: req.officer.name, username: req.officer.username, gate: req.officer.gate } })
  })

  router.delete('/officers/session', requireOfficer, async (req, res, next) => {
    try {
      await pool.query('DELETE FROM officer_sessions WHERE token = $1', [req.officer.token])
      res.json({ ok: true })
    } catch (error) {
      next(error)
    }
  })

  router.post('/officers', requireAdmin, async (req, res, next) => {
    try {
      const id = String(req.body?.id ?? '').trim()
      const name = String(req.body?.name ?? '').trim()
      const username = String(req.body?.username ?? '').trim()
      const password = String(req.body?.password ?? '')
      const gate = normalizeGate(req.body?.gate) ?? 1

      if (!name || !username) {
        return res.status(400).json({ error: 'Nama dan username wajib diisi' })
      }

      if (id) {
        const existing = await pool.query('SELECT * FROM officers WHERE id = $1', [id])
        if (existing.rowCount === 0) return res.status(404).json({ error: 'Petugas tidak ditemukan' })
        const passwordHash = password
          ? hashPassword(password)
          : existing.rows[0].password_hash
        await pool.query(
          'UPDATE officers SET name = $1, username = $2, password_hash = $3, gate = $4 WHERE id = $5',
          [name, username, passwordHash, gate, id],
        )
      } else {
        if (!password) return res.status(400).json({ error: 'Password wajib diisi untuk petugas baru' })
        await pool.query(
          'INSERT INTO officers (id, name, username, password_hash, gate) VALUES ($1, $2, $3, $4, $5)',
          [createId('ofc'), name, username, hashPassword(password), gate],
        )
      }

      broadcast(['officers'])
      res.json({ ok: true })
    } catch (error) {
      if (error?.code === '23505') {
        return res.status(409).json({ error: 'Username sudah dipakai petugas lain' })
      }
      next(error)
    }
  })

  router.delete('/officers/:id', requireAdmin, async (req, res, next) => {
    try {
      await pool.query('DELETE FROM officers WHERE id = $1', [req.params.id])
      broadcast(['officers'])
      res.json({ ok: true })
    } catch (error) {
      next(error)
    }
  })

  router.put('/settings', async (req, res, next) => {
    try {
      const settings = req.body ?? {}
      await pool.query(
        `INSERT INTO app_settings (key, value) VALUES ('display', $1::jsonb)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
        [JSON.stringify(settings)],
      )
      broadcast(['settings'])
      res.json({ ok: true, settings })
    } catch (error) {
      next(error)
    }
  })

  router.use((req, res) => {
    res.status(404).json({ error: 'Endpoint tidak ditemukan' })
  })

  return router
}
