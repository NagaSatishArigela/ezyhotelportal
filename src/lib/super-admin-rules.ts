/** Checks for the super admin's commission and festival settings; the server checks again. */
import { dayCount, MAX_DAYS } from './festival-prices'

/** "10, 20, 30" → [10, 20, 30], or a message for the field. */
export function parsePercents(text: string): number[] | string {
  const bits = text.split(/[,\s]+/).map((b) => b.replace(/%$/, '')).filter(Boolean)
  if (bits.length > 6) return 'At most 6 increases'
  const nums = bits.map(Number)
  if (nums.some((n) => !Number.isInteger(n) || n < 1 || n > 100)) return 'Whole percents from 1 to 100, separated by commas'
  if (new Set(nums).size !== nums.length) return 'Each increase once'
  return [...nums].sort((a, b) => a - b)
}

/** "" → null (platform default); otherwise a rate 0–30 with at most two decimals, or a message. */
export function parseCommission(text: string): number | null | string {
  const t = text.trim().replace(/%$/, '')
  if (!t) return null
  const n = Number(t)
  if (!Number.isFinite(n) || n < 0 || n > 30) return 'Enter a rate from 0 to 30%'
  if (Math.round(n * 100) !== n * 100) return 'Use at most two decimals'
  return n
}

export type FestivalDateDraft = { name: string; startsOn: string; endsOn: string }

export function festivalDateProblems(d: FestivalDateDraft): string[] {
  const errors: string[] = []
  if (d.name.trim().length < 2) errors.push('Give the festival a name.')
  if (!d.startsOn || !d.endsOn) errors.push('Choose the first and last day.')
  else if (d.endsOn < d.startsOn) errors.push('The last day must be on or after the first day.')
  else if (dayCount(d.startsOn, d.endsOn) > MAX_DAYS) errors.push(`A festival can cover at most ${MAX_DAYS} days.`)
  return errors
}
