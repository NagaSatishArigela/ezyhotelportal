import type { DeskPaymentMethod, GuestIdType, NoteCategory, RoomTypeKey } from '@/lib/api/desk'
import { formatINR } from '@/lib/utils'

export const ROOM_TYPE_LABEL: Record<RoomTypeKey, string> = {
  ac: 'AC Room',
  nonac: 'Non-AC Room',
  suite: 'Suite',
  dorm: 'Dorm bed',
}

export function roomTypeLabel(type?: string | null, name?: string | null): string {
  if (name) return name
  if (type && type in ROOM_TYPE_LABEL) return ROOM_TYPE_LABEL[type as RoomTypeKey]
  return 'Room'
}

export const ID_TYPES: { value: GuestIdType; label: string }[] = [
  { value: 'aadhaar', label: 'Aadhaar' },
  { value: 'passport', label: 'Passport' },
  { value: 'driving_licence', label: 'Driving licence' },
  { value: 'voter_id', label: 'Voter ID' },
]

export function idTypeLabel(t?: string | null): string {
  return ID_TYPES.find((x) => x.value === t)?.label ?? (t === 'other' ? 'Other ID' : '—')
}

export const PAYMENT_METHODS: { value: DeskPaymentMethod; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'hotel_upi', label: 'Hotel UPI' },
  { value: 'hotel_card', label: 'Hotel card' },
]

export function paymentMethodLabel(m?: string | null): string {
  if (m === 'online') return 'Online (app)'
  return PAYMENT_METHODS.find((x) => x.value === m)?.label ?? '—'
}

export const NOTE_CATEGORIES: { value: NoteCategory; label: string }[] = [
  { value: 'complaint', label: 'Complaint' },
  { value: 'request', label: 'Request' },
  { value: 'damage', label: 'Damage' },
  { value: 'lost_item', label: 'Lost item' },
  { value: 'police', label: 'Police visit' },
  { value: 'other', label: 'Other' },
]

export function noteCategoryLabel(c: string): string {
  return NOTE_CATEGORIES.find((x) => x.value === c)?.label ?? c
}

export const INDIAN = 'Indian'
/** Nationality option that asks for the passport country in a text box. */
export const OTHER_COUNTRY = 'Other'

/** Guests' nationalities seen most at Indian hotels. The value sent is the passport country. */
export const NATIONALITY_OPTIONS: { value: string; label: string }[] = [
  { value: INDIAN, label: 'Indian' },
  ...[
    'Australia', 'Bangladesh', 'Bhutan', 'Canada', 'China', 'France', 'Germany', 'Italy', 'Japan', 'Malaysia',
    'Maldives', 'Nepal', 'Netherlands', 'Russia', 'Saudi Arabia', 'Singapore', 'South Korea', 'Sri Lanka',
    'Thailand', 'United Arab Emirates', 'United Kingdom', 'United States',
  ].map((c) => ({ value: c, label: c })),
  { value: OTHER_COUNTRY, label: 'Other country' },
]

/** Paise → "₹1,234" */
export function inr(paise: number | null | undefined): string {
  return formatINR(Math.round((paise ?? 0) / 100))
}

/** "98•••••120" — the desk only needs enough digits to recognise a guest. */
export function maskedPhone(phone?: string | null): string {
  if (!phone) return '—'
  const d = phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '')
  if (d.length < 6) return phone
  return `${d.slice(0, 2)}••• ••${d.slice(-3)}`
}

export function hoursOptionLabel(h: number): string {
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'}`
  const days = Math.floor(h / 24)
  const extra = h % 24
  return `${days} day${days === 1 ? '' : 's'}${extra ? ` + ${extra} h` : ''}`
}

/** Walk-in / extension lengths: every hour from the hotel minimum to 24 h, then whole days up to 7. */
export function stayHourOptions(minHours: number, maxHours = 168): number[] {
  const out: number[] = []
  for (let h = Math.max(1, minHours); h <= Math.min(24, maxHours); h++) out.push(h)
  for (let d = 2; d * 24 <= maxHours; d++) out.push(d * 24)
  return out
}

/** The value sent as `nationality`: "Indian" or the passport country (typed when "Other country"). */
export function nationalityValue(nationality: string, country?: string): string {
  if (nationality === INDIAN) return INDIAN
  if (nationality === OTHER_COUNTRY) return country?.trim() || 'Foreign national'
  return nationality
}

/** "₹1,234", or "—" when the server hides the amount (managers without revenue access). */
export function inrOrDash(paise: number | null | undefined): string {
  return paise == null ? '—' : inr(paise)
}
