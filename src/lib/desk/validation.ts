import type { GuestIdType } from '@/lib/api/desk'
import { INDIAN, OTHER_COUNTRY } from './labels'

// Client checks mirror the prototype's messages (confirmCheckIn and friends).
// The server re-checks everything; its message is shown when it disagrees.

export interface GuestIdFields {
  idType: GuestIdType
  last4: string
  nationality: string
  /** Passport country, typed when nationality is "Other country". */
  country?: string
  seen: boolean
}

export interface CheckInFields extends GuestIdFields {
  roomNumber: string
  adults: string
}

export interface InHouseRoom {
  roomNumber: string
  guestName: string | null
}

export function roomTakenBy(roomNumber: string, inHouse: InHouseRoom[]): InHouseRoom | null {
  const r = roomNumber.trim().toLowerCase()
  if (!r) return null
  return inHouse.find((x) => x.roomNumber && x.roomNumber.trim().toLowerCase() === r) ?? null
}

export function validateGuestId(f: GuestIdFields, requireId: boolean): string | null {
  if (f.nationality === OTHER_COUNTRY && (f.country ?? '').trim().length < 2) return 'Enter the country on the guest’s passport.'
  if (!requireId) {
    if (f.last4 && !/^\d{4}$/.test(f.last4)) return 'Enter the last 4 digits of the ID (numbers only).'
    return null
  }
  if (!/^\d{4}$/.test(f.last4)) return 'Enter the last 4 digits of the ID (numbers only).'
  if (f.nationality !== INDIAN && f.idType !== 'passport') return 'Foreign guests must show a passport.'
  if (!f.seen) return 'Confirm you have seen the original ID.'
  return null
}

export function validateCheckIn(
  f: CheckInFields,
  ctx: { bookedGuests: number; requireId: boolean; inHouse: InHouseRoom[] },
): string | null {
  if (!f.roomNumber.trim()) return 'Enter the room number you are giving the guest.'
  const taken = roomTakenBy(f.roomNumber, ctx.inHouse)
  if (taken) return `Room ${f.roomNumber.trim()} is occupied by ${taken.guestName ?? 'another guest'}. Pick another room.`
  const idErr = validateGuestId(f, ctx.requireId)
  if (idErr) return idErr
  const adults = Number(f.adults)
  const max = ctx.bookedGuests + 1
  if (!(adults >= 1) || adults > max || !Number.isInteger(adults)) return `Adults must be between 1 and ${max}.`
  return null
}

export interface WalkInFields extends GuestIdFields {
  roomTypeId: string
  guestName: string
  guestPhone: string
  guestCount: string
  roomNumber: string
}

/** 10-digit Indian mobile, accepting +91 / 0 prefixes and spaces. */
export function normalisePhone(raw: string): string {
  return raw.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '').replace(/^0(?=\d{10}$)/, '')
}

export function validateWalkIn(f: WalkInFields, ctx: { requireId: boolean; inHouse: InHouseRoom[]; maxGuests?: number }): string | null {
  if (!f.roomTypeId) return 'Pick a room type that is free.'
  if (f.guestName.trim().length < 2) return 'Enter the guest’s name.'
  if (!/^[6-9]\d{9}$/.test(normalisePhone(f.guestPhone))) return 'Enter a 10-digit Indian mobile number.'
  const n = Number(f.guestCount)
  const max = ctx.maxGuests ?? 10
  if (!Number.isInteger(n) || n < 1 || n > max) return `Guests must be between 1 and ${max}.`
  if (!f.roomNumber.trim()) return 'Enter the room number you are giving the guest.'
  const taken = roomTakenBy(f.roomNumber, ctx.inHouse)
  if (taken) return `Room ${f.roomNumber.trim()} is occupied by ${taken.guestName ?? 'another guest'}. Pick another room.`
  return validateGuestId(f, ctx.requireId)
}

export function validateReason(reason: string, required: boolean): string | null {
  if (required && reason.trim().length < 5) return 'Add a short reason (at least 5 characters).'
  return null
}

export function validateFormCRef(ref: string): string | null {
  return /^[A-Z0-9-]{6,}$/i.test(ref.trim()) ? null : 'Enter the reference number from the FRRO portal (6+ letters or digits).'
}

export function validateNote(text: string): string | null {
  return text.trim().length < 5 ? 'Write a short note (at least 5 characters).' : null
}
