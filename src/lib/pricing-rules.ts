/**
 * Owner-side pricing rules (M11, decided by Naga Dec 24–25, 2026).
 *
 * Pure functions only, so every message is unit-tested. They mirror the
 * server's `validateRates` (src/modules/bookings/pricing/pricing.ts) so the
 * owner sees the same wording before saving; the server stays the authority.
 *
 *  - Hourly rate ₹100 – ₹5,000 (platform settings, defaults below)
 *  - Full-day price at least 4× the hourly rate
 *  - Price for H hours (< 24): min(H × hourly, full-day price)
 *  - Room types are fixed: AC, Non-AC, Suite, Dorm (not renamable)
 *  - Minimum stay per hotel: 1, 2 or 3 hours (default 3)
 */

export type FixedRoomType = 'ac' | 'nonac' | 'suite' | 'dorm'

export const ROOM_TYPE_ORDER: FixedRoomType[] = ['ac', 'nonac', 'suite', 'dorm']

export const FIXED_ROOM_TYPE_LABELS: Record<FixedRoomType, string> = {
  ac: 'AC',
  nonac: 'Non-AC',
  suite: 'Suite',
  dorm: 'Dorm',
}

export function roomTypeLabel(type: string): string {
  return FIXED_ROOM_TYPE_LABELS[type as FixedRoomType] ?? type
}

export interface RateRules {
  hourlyMinRupees: number
  hourlyMaxRupees: number
  dayToHourlyMinRatio: number
}

export const DEFAULT_RATE_RULES: RateRules = {
  hourlyMinRupees: 100,
  hourlyMaxRupees: 5000,
  dayToHourlyMinRatio: 4,
}

/** Stay lengths shown in every owner price preview. */
export const PREVIEW_HOURS = [3, 6, 12, 24] as const

export const MIN_STAY_OPTIONS = [1, 2, 3] as const
export type MinStayHours = (typeof MIN_STAY_OPTIONS)[number]
export const DEFAULT_MIN_STAY: MinStayHours = 3

export const CLEANING_BUFFER_OPTIONS = [15, 30, 45, 60] as const
export const DEFAULT_CLEANING_BUFFER = 30

export const HOURS_PER_DAY = 24

export function rupeesText(rupees: number): string {
  return `₹${Math.round(rupees).toLocaleString('en-IN')}`
}

export function paiseText(paise: number): string {
  return rupeesText(paise / 100)
}

export function isMinStayHours(value: unknown): value is MinStayHours {
  return value === 1 || value === 2 || value === 3
}

/** Coerce a stored minimum stay (legacy drafts allowed 4–6) to 1, 2 or 3. Unknown → 3. */
export function normaliseMinStay(value: unknown): MinStayHours {
  const n = typeof value === 'string' ? Number(value) : value
  return isMinStayHours(n) ? n : DEFAULT_MIN_STAY
}

export interface RateInput {
  /** Rupees; null / undefined / NaN = not set. */
  hourly: number | null | undefined
  fullday: number | null | undefined
}

export interface RateCheckOptions {
  requireHourly?: boolean
  requireFullday?: boolean
}

export interface RateCheck {
  hourly?: string
  fullday?: string
  /** Problem that belongs to neither field alone (e.g. nothing set). */
  form?: string
  valid: boolean
  messages: string[]
}

function isSet(v: number | null | undefined): v is number {
  return typeof v === 'number' && !Number.isNaN(v)
}

/** Smallest full-day price allowed for an hourly rate (rupees). */
export function minFulldayFor(hourlyRupees: number, rules: RateRules = DEFAULT_RATE_RULES): number {
  return Math.ceil(hourlyRupees * rules.dayToHourlyMinRatio)
}

/**
 * Live checks for one room type's prices. Returns a message per field, in the
 * words the server uses, so the owner can fix them before saving.
 */
export function checkRoomRates(
  input: RateInput,
  rules: RateRules = DEFAULT_RATE_RULES,
  opts: RateCheckOptions = {},
): RateCheck {
  const out: RateCheck = { valid: true, messages: [] }
  const { hourly, fullday } = input

  if (isSet(hourly)) {
    if (!Number.isInteger(hourly)) {
      out.hourly = 'Enter the hourly rate in whole rupees.'
    } else if (hourly < rules.hourlyMinRupees || hourly > rules.hourlyMaxRupees) {
      out.hourly = `Hourly rate must be between ${rupeesText(rules.hourlyMinRupees)} and ${rupeesText(rules.hourlyMaxRupees)}.`
    }
  } else if (opts.requireHourly) {
    out.hourly = 'Enter an hourly rate.'
  }

  if (isSet(fullday)) {
    if (!Number.isInteger(fullday) || fullday <= 0) {
      out.fullday = 'Enter the full-day price in whole rupees.'
    } else if (isSet(hourly) && Number.isInteger(hourly)) {
      const min = minFulldayFor(hourly, rules)
      if (fullday < min) {
        out.fullday = `Full-day price must be at least ${rules.dayToHourlyMinRatio}× the hourly rate (${rupeesText(min)} or more).`
      }
    }
  } else if (opts.requireFullday) {
    out.fullday = 'Enter a full-day price.'
  }

  if (!isSet(hourly) && !isSet(fullday) && !opts.requireHourly && !opts.requireFullday) {
    out.form = 'Set an hourly rate, a full-day price, or both.'
  }

  out.messages = [out.hourly, out.fullday, out.form].filter((m): m is string => !!m)
  out.valid = out.messages.length === 0
  return out
}

/**
 * Smallest stay (hours) whose hourly total reaches the full-day price, or
 * null when there is no cap below 24 hours. Same rule as the server.
 */
export function capFromHours(hourlyRupees: number | null | undefined, fulldayRupees: number | null | undefined): number | null {
  if (!isSet(hourlyRupees) || !isSet(fulldayRupees) || hourlyRupees <= 0) return null
  const h = Math.ceil(fulldayRupees / hourlyRupees)
  return h < HOURS_PER_DAY ? h : null
}

/** The sentence owners see under the preview. */
export function capSentence(cap: number | null, hasDayPrice: boolean, hasHourly: boolean): string {
  if (!hasHourly) return 'This room type is sold by the full day only.'
  if (!hasDayPrice) return 'Set a full-day price so long stays never cost more than a day. Until then stays are limited to 12 hours.'
  if (cap == null) return 'Every stay under 24 hours is charged by the hour.'
  return `Stays of ${cap} hours or more cost the full-day price.`
}

/** "5 h", "1 day", "1 day + 2 h", "2 days + 3 h". */
export function stayLabel(hours: number): string {
  if (hours < HOURS_PER_DAY) return `${hours} h`
  const days = Math.floor(hours / HOURS_PER_DAY)
  const extra = hours % HOURS_PER_DAY
  const d = `${days} day${days === 1 ? '' : 's'}`
  return extra ? `${d} + ${extra} h` : d
}

/**
 * Trade-off note for short minimum stays (plan §2): the cleaning buffer applies
 * to every stay, so a 1-hour stay with a 30-minute buffer keeps the room busy
 * 90 minutes for 60 minutes of billing. Null when the minimum is 3 hours.
 */
export function bufferTradeoffNote(minStayHours: number, bufferMinutes: number): string | null {
  if (minStayHours >= 3) return null
  const billed = minStayHours * 60
  const busy = billed + bufferMinutes
  const tail = bufferMinutes > 15
    ? ' Hotels that want many short stays often pair them with a 15-minute cleaning buffer.'
    : ''
  return `A ${minStayHours}-hour stay keeps the room busy ${busy} minutes (stay plus cleaning) for ${billed} minutes of billing.${tail}`
}

/** Paise ↔ rupees for form fields (empty string = not set). */
export function rupeesFromPaise(paise: number | null | undefined): number | null {
  return paise == null ? null : Math.round(paise / 100)
}

export function paiseFromRupees(rupees: number | null | undefined): number | undefined {
  return isSet(rupees) ? Math.round(rupees * 100) : undefined
}

/** Parse a number input's value: '' → null. */
export function parseRupeeInput(value: string): number | null {
  if (value.trim() === '') return null
  const n = Number(value)
  return Number.isNaN(n) ? null : n
}

/** Indian mobile number as the server accepts it (10 digits, starts 6–9). */
export function isIndianMobile(value: string): boolean {
  return /^[6-9]\d{9}$/.test(value)
}
