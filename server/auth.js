import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

const KEY_LENGTH = 64

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(String(password), salt, KEY_LENGTH).toString('hex')
  return `${salt}:${hash}`
}

export function verifyPassword(password, stored) {
  const [salt, hash] = String(stored ?? '').split(':')
  if (!salt || !hash) return false
  const expected = Buffer.from(hash, 'hex')
  const candidate = scryptSync(String(password), salt, KEY_LENGTH)
  return candidate.length === expected.length && timingSafeEqual(candidate, expected)
}

export function createId(prefix) {
  return `${prefix}-${randomBytes(8).toString('hex')}`
}
