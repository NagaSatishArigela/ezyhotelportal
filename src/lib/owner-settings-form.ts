import { z } from 'zod'
import type { OwnerSettings, UpdateOwnerSettings } from '@/lib/api/ownerSettings'
import { CLEANING_BUFFER_OPTIONS, DEFAULT_CLEANING_BUFFER, normaliseMinStay } from '@/lib/pricing-rules'

/** Owner settings form: schema and server ↔ form mapping (M11 contract fields). */
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/
export const MIN_AGES = [18, 19, 20, 21, 22, 23, 24, 25] as const

export const settingsSchema = z
  .object({
    minBookingHours: z.number().int().min(1).max(3),
    cleaningBufferMinutes: z.number().refine((v) => (CLEANING_BUFFER_OPTIONS as readonly number[]).includes(v), 'Pick 15, 30, 45 or 60 minutes'),
    checkinFrom: z.string().regex(HHMM, 'Use a time like 06:00'),
    checkinTo: z.string().regex(HHMM, 'Use a time like 22:00'),
    nightDesk: z.boolean(),
    defaultCheckinTime: z.string().regex(HHMM, 'Use a time like 12:00').or(z.literal('')),
    defaultCheckoutTime: z.string().regex(HHMM, 'Use a time like 11:00').or(z.literal('')),
    requireGuestId: z.boolean(),
    managersSeeRevenue: z.boolean(),
    couplesWelcome: z.boolean(),
    localIdAccepted: z.boolean(),
    minGuestAge: z.number().int().min(18, 'Minimum 18').max(25, 'Maximum 25'),
    dailyReportEmail: z.boolean(),
    whatsappAlerts: z.boolean(),
    isActive: z.boolean(),
  })
  .refine((v) => v.nightDesk || v.checkinFrom < v.checkinTo, {
    path: ['checkinTo'],
    message: 'The last check-in time must be after the first.',
  })
export type SettingsForm = z.infer<typeof settingsSchema>

/** Server values → form, with the plan's defaults for fields an older server doesn't send. */
export function settingsToForm(s: OwnerSettings): SettingsForm {
  const buffer = Number(s.cleaningBufferMinutes ?? DEFAULT_CLEANING_BUFFER)
  return {
    minBookingHours: normaliseMinStay(s.minBookingHours),
    cleaningBufferMinutes: (CLEANING_BUFFER_OPTIONS as readonly number[]).includes(buffer) ? buffer : DEFAULT_CLEANING_BUFFER,
    checkinFrom: s.checkinFrom ?? '06:00',
    checkinTo: s.checkinTo ?? '22:00',
    nightDesk: s.nightDesk ?? false,
    defaultCheckinTime: s.defaultCheckinTime ?? '',
    defaultCheckoutTime: s.defaultCheckoutTime ?? '',
    requireGuestId: s.requireGuestId ?? true,
    managersSeeRevenue: s.managersSeeRevenue ?? false,
    couplesWelcome: s.couplesWelcome ?? true,
    localIdAccepted: s.localIdAccepted ?? false,
    minGuestAge: s.minGuestAge ?? 18,
    dailyReportEmail: s.dailyReportEmail ?? true,
    whatsappAlerts: s.whatsappAlerts ?? true,
    isActive: s.isActive,
  }
}

export function settingsToPayload(v: SettingsForm): UpdateOwnerSettings {
  return {
    minBookingHours: v.minBookingHours as UpdateOwnerSettings['minBookingHours'],
    cleaningBufferMinutes: v.cleaningBufferMinutes as UpdateOwnerSettings['cleaningBufferMinutes'],
    checkinFrom: v.checkinFrom,
    checkinTo: v.checkinTo,
    nightDesk: v.nightDesk,
    defaultCheckinTime: v.defaultCheckinTime || undefined,
    defaultCheckoutTime: v.defaultCheckoutTime || undefined,
    requireGuestId: v.requireGuestId,
    managersSeeRevenue: v.managersSeeRevenue,
    couplesWelcome: v.couplesWelcome,
    localIdAccepted: v.localIdAccepted,
    minGuestAge: v.minGuestAge,
    dailyReportEmail: v.dailyReportEmail,
    whatsappAlerts: v.whatsappAlerts,
    isActive: v.isActive,
  }
}

