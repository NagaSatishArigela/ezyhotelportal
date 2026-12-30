import { describe, expect, it } from 'vitest'
import { apiBaseUrl } from '@/lib/api-base'

describe('apiBaseUrl', () => {
  it('drops a trailing slash so paths never start with //', () => {
    expect(apiBaseUrl('https://api.example.com/')).toBe('https://api.example.com')
    expect(`${apiBaseUrl('https://api.example.com//')}/auth/refresh-token`).toBe('https://api.example.com/auth/refresh-token')
  })
  it('keeps an address with no trailing slash as it is', () => {
    expect(apiBaseUrl('https://api.example.com/v1')).toBe('https://api.example.com/v1')
  })
  it('falls back to /api when unset or blank', () => {
    expect(apiBaseUrl(undefined)).toBe('/api')
    expect(apiBaseUrl('  ')).toBe('/api')
    expect(apiBaseUrl('/')).toBe('/api')
  })
})
