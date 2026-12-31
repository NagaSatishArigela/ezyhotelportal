import { describe, expect, it } from 'vitest'
import { parseLoginReason, returnToFor, safeReturnTo } from '@/lib/return-to'

describe('safeReturnTo', () => {
  it('keeps portal paths with their search', () => {
    expect(safeReturnTo('/owner/bookings?date=2026-12-31')).toBe('/owner/bookings?date=2026-12-31')
  })
  it.each(['https://evil.example', '//evil.example/x', '/\\evil.example', 'owner/today', '/login', '/', '/login?x=1', '/forgot-password', 42, undefined])(
    'refuses %s',
    (value) => expect(safeReturnTo(value)).toBeUndefined(),
  )
})

describe('returnToFor', () => {
  it('accepts a page in the signed-in role area', () => {
    expect(returnToFor('super_admin', '/super-admin/users')).toBe('/super-admin/users')
    expect(returnToFor('manager', '/owner/today')).toBe('/owner/today')
  })
  it("refuses another role's area", () => {
    expect(returnToFor('admin', '/super-admin/settings')).toBeUndefined()
    expect(returnToFor('owner', '/admin/verification')).toBeUndefined()
    expect(returnToFor('support', '/supportx')).toBeUndefined()
  })
})

it('parses only known login reasons', () => {
  expect(parseLoginReason('expired')).toBe('expired')
  expect(parseLoginReason('<script>')).toBeUndefined()
})
