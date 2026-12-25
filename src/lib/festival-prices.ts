/**
 * Festival prices: what the owner sees and types. The server is the source of
 * truth (it re-checks everything and prices every booking); these helpers
 * only mirror its rules so the form can explain itself before saving.
 */
import type { FestivalMode, FestivalRule, RoomPrices } from './api/festivalPrices'
import { inr } from './desk/labels'

/** Default limit; the super admin's setting (FestivalPricesView.maxRaisePct) wins. */
export const MAX_RAISE_PCT = 50
export const MAX_CUT_PCT = 50
export const MAX_DAYS = 31

/** The super admin's festival settings, as the server sends them. */
export interface FestivalLimits {
  maxRaisePct: number
  presetPercents: number[]
}

export const DEFAULT_LIMITS: FestivalLimits = { maxRaisePct: MAX_RAISE_PCT, presetPercents: [10, 20, 30] }

/** "10%, 20% or 30%" */
export function percentList(list: number[]): string {
  const bits = list.map((p) => `${p}%`)
  return bits.length <= 1 ? bits.join('') : `${bits.slice(0, -1).join(', ')} or ${bits[bits.length - 1]}`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function parts(d: string): [number, number, number] {
  const [y, m, day] = d.split('-').map(Number)
  return [y, m, day]
}

/** "Oct 27 to 31, 2027", "Dec 31, 2026 to Jan 1, 2027", "Mar 9, 2027". */
export function dateRangeLabel(startsOn: string, endsOn: string): string {
  const [y1, m1, d1] = parts(startsOn)
  const [y2, m2, d2] = parts(endsOn)
  if (startsOn === endsOn) return `${MONTHS[m1 - 1]} ${d1}, ${y1}`
  if (y1 !== y2) return `${MONTHS[m1 - 1]} ${d1}, ${y1} to ${MONTHS[m2 - 1]} ${d2}, ${y2}`
  if (m1 !== m2) return `${MONTHS[m1 - 1]} ${d1} to ${MONTHS[m2 - 1]} ${d2}, ${y1}`
  return `${MONTHS[m1 - 1]} ${d1} to ${d2}, ${y1}`
}

export function dayCount(startsOn: string, endsOn: string): number {
  return Math.round((Date.parse(`${endsOn}T00:00:00Z`) - Date.parse(`${startsOn}T00:00:00Z`)) / 86_400_000) + 1
}

/** "20% above normal", "10% below normal", "₹350 an hour, ₹2,000 a day". */
export function changeLabel(rule: Pick<FestivalRule, 'mode' | 'percent' | 'hourlyRatePaise' | 'fulldayRatePaise'>): string {
  if (rule.mode === 'percent') {
    const p = rule.percent ?? 0
    return p >= 0 ? `${p}% above normal` : `${-p}% below normal`
  }
  const bits: string[] = []
  if (rule.hourlyRatePaise != null) bits.push(`${inr(rule.hourlyRatePaise)} an hour`)
  if (rule.fulldayRatePaise != null) bits.push(`${inr(rule.fulldayRatePaise)} a day`)
  return bits.join(', ')
}

/** "₹200 → ₹240 an hour · ₹1,000 → ₹1,200 a day" */
export function priceChangeLine(normal: RoomPrices, festival: RoomPrices): string {
  const bits: string[] = []
  if (normal.hourlyRatePaise != null && festival.hourlyRatePaise != null) {
    bits.push(`${inr(normal.hourlyRatePaise)} → ${inr(festival.hourlyRatePaise)} an hour`)
  }
  if (normal.fulldayRatePaise != null && festival.fulldayRatePaise != null) {
    bits.push(`${inr(normal.fulldayRatePaise)} → ${inr(festival.fulldayRatePaise)} a day`)
  }
  return bits.join(' · ')
}

const wholeRupees = (p: number) => Math.round(p / 100) * 100
const ceiling = (normal: number, maxRaisePct: number = MAX_RAISE_PCT) => Math.floor((normal * (100 + maxRaisePct)) / 100)

/** The room's festival prices, as the server works them out (before its hourly range check). */
export function previewFestival(
  room: RoomPrices,
  rule: { mode: FestivalMode; percent?: number | null; hourlyRatePaise?: number | null; fulldayRatePaise?: number | null },
  maxRaisePct: number = MAX_RAISE_PCT,
): RoomPrices {
  const one = (normal: number | null, fest: number | null | undefined) =>
    normal == null ? null : fest == null ? normal : Math.max(0, Math.min(fest, ceiling(normal, maxRaisePct)))
  if (rule.mode === 'percent') {
    const pct = Math.max(-MAX_CUT_PCT, Math.min(maxRaisePct, rule.percent ?? 0))
    return {
      hourlyRatePaise: one(room.hourlyRatePaise, room.hourlyRatePaise == null ? null : wholeRupees((room.hourlyRatePaise * (100 + pct)) / 100)),
      fulldayRatePaise: one(room.fulldayRatePaise, room.fulldayRatePaise == null ? null : wholeRupees((room.fulldayRatePaise * (100 + pct)) / 100)),
    }
  }
  return {
    hourlyRatePaise: one(room.hourlyRatePaise, rule.hourlyRatePaise ?? room.hourlyRatePaise),
    fulldayRatePaise: one(room.fulldayRatePaise, rule.fulldayRatePaise ?? room.fulldayRatePaise),
  }
}

export interface FestivalFormValues {
  name: string
  roomTypeId: string
  startsOn: string
  endsOn: string
  mode: FestivalMode
  percent: string
  hourlyRupees: string
  dayRupees: string
}

/** Problems the owner can fix before saving; the server checks again. */
export function festivalFormProblems(
  v: FestivalFormValues,
  today: string,
  room: RoomPrices | null,
  limits: FestivalLimits = DEFAULT_LIMITS,
): string[] {
  const errors: string[] = []
  if (v.name.trim().length < 2) errors.push('Give the festival price a name.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.startsOn) || !/^\d{4}-\d{2}-\d{2}$/.test(v.endsOn)) {
    errors.push('Choose the start and end dates.')
  } else {
    if (v.endsOn < v.startsOn) errors.push('The end date must be on or after the start date.')
    else if (dayCount(v.startsOn, v.endsOn) > MAX_DAYS) errors.push(`A festival price can cover at most ${MAX_DAYS} days.`)
    if (v.endsOn < today) errors.push('The dates have already passed.')
  }
  if (v.mode === 'percent') {
    const allowed = limits.presetPercents.filter((x) => x <= limits.maxRaisePct)
    if (!allowed.includes(Number(v.percent))) {
      errors.push(allowed.length ? `Pick one of the increases: ${percentList(allowed)}.` : 'Set your own prices for one room type.')
    }
  } else {
    if (!v.roomTypeId) errors.push('Pick one room type for a fixed festival price.')
    const h = v.hourlyRupees.trim() ? Number(v.hourlyRupees) : null
    const d = v.dayRupees.trim() ? Number(v.dayRupees) : null
    if (h == null && d == null) errors.push('Enter the festival hourly price, day price, or both.')
    for (const x of [h, d]) if (x != null && (!Number.isInteger(x) || x <= 0)) errors.push('Prices must be whole rupees.')
    if (room) {
      if ((h != null && room.hourlyRatePaise != null && h * 100 > ceiling(room.hourlyRatePaise, limits.maxRaisePct)) ||
        (d != null && room.fulldayRatePaise != null && d * 100 > ceiling(room.fulldayRatePaise, limits.maxRaisePct))) {
        errors.push(`A festival price can be at most ${limits.maxRaisePct}% above normal.`)
      }
      if (h != null && room.hourlyRatePaise == null) errors.push('This room type has no hourly price to change.')
      if (d != null && room.fulldayRatePaise == null) errors.push('This room type has no full-day price to change.')
    }
  }
  return [...new Set(errors)]
}

export function formToInput(v: FestivalFormValues) {
  const fixed = v.mode === 'fixed'
  return {
    name: v.name.trim(),
    roomTypeId: v.roomTypeId || null,
    startsOn: v.startsOn,
    endsOn: v.endsOn,
    mode: v.mode,
    percent: fixed ? null : Number(v.percent),
    hourlyRatePaise: fixed && v.hourlyRupees.trim() ? Number(v.hourlyRupees) * 100 : null,
    fulldayRatePaise: fixed && v.dayRupees.trim() ? Number(v.dayRupees) * 100 : null,
  }
}

export function ruleToForm(r: FestivalRule, firstPercent: number | null = 20): FestivalFormValues {
  return {
    name: r.name,
    roomTypeId: r.roomTypeId ?? '',
    startsOn: r.startsOn,
    endsOn: r.endsOn,
    mode: r.mode,
    percent: r.percent != null ? String(r.percent) : firstPercent != null ? String(firstPercent) : '',
    hourlyRupees: r.hourlyRatePaise != null ? String(r.hourlyRatePaise / 100) : '',
    dayRupees: r.fulldayRatePaise != null ? String(r.fulldayRatePaise / 100) : '',
  }
}

/** A blank form: the first ready-made increase picked, or own prices when there are none. */
export function emptyFestivalForm(presetPercents: number[]): FestivalFormValues {
  return { ...EMPTY_FESTIVAL_FORM, percent: presetPercents[0] != null ? String(presetPercents[0]) : '' }
}

export const EMPTY_FESTIVAL_FORM: FestivalFormValues = {
  name: '',
  roomTypeId: '',
  startsOn: '',
  endsOn: '',
  mode: 'percent',
  percent: '20',
  hourlyRupees: '',
  dayRupees: '',
}
