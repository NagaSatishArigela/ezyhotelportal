import { api } from '../api'
import type { OwnerBookingStatus, OwnerBookingType } from './ownerBookings'

// Front desk API (M11 contract). Every path is under
// /owner/properties/:propertyId and is open to the property's OWNER and
// MANAGER/STAFF unless noted. Money is integer paise; times are UTC ISO.

export type RoomTypeKey = 'ac' | 'nonac' | 'suite' | 'dorm'
export type BookingSource = 'app' | 'walk_in'
export type PaymentStatus = 'pending' | 'success' | 'failed' | 'refunded'
export type GuestIdType = 'aadhaar' | 'passport' | 'driving_licence' | 'voter_id' | 'other'
export type FormCStatus = 'not_needed' | 'pending' | 'filed'
export type DeskPaymentMethod = 'cash' | 'hotel_upi' | 'hotel_card'
export type NoteCategory = 'request' | 'complaint' | 'damage' | 'lost_item' | 'police' | 'other'

export interface Quote {
  hours: number
  fullDays: number
  extraHours: number
  basePaise: number
  capApplied: boolean
  label: string
  gstRatePct: number
  gstPaise: number
  totalPaise: number
  commissionPct: number
  commissionPaise: number
  ownerEarningsPaise: number
  capFromHours: number | null
}

/** A booking as the desk sees it. Optional fields are only on some endpoints. */
export interface DeskBooking {
  id: string
  bookingRef: string
  roomTypeId: string
  roomType?: RoomTypeKey | null
  roomTypeName?: string | null
  source?: BookingSource
  bookingType?: OwnerBookingType
  checkInAt: string
  checkOutAt: string
  blockedUntil?: string | null
  durationHours: number
  guestCount: number
  guestName: string | null
  guestPhone: string | null
  baseAmountPaise?: number
  gstAmountPaise?: number
  gstRatePct?: number | string | null
  totalAmountPaise: number
  extensionAmountPaise?: number | null
  status: OwnerBookingStatus
  paymentStatus?: PaymentStatus
  /** Desk payment method of a walk-in, when the list includes it. */
  paymentMethod?: DeskPaymentMethod | null
  roomNumber?: string | null
  checkedInAt?: string | null
  checkedOutAt?: string | null
  noShowAt?: string | null
  cancelledAt?: string | null
  refundAmountPaise?: number | null
  guestIdType?: GuestIdType | null
  guestIdMasked?: string | null
  nationality?: string | null
  formCStatus?: FormCStatus
  formCRef?: string | null
  stayLabel?: string | null
  isFlagged?: boolean
  flagType?: string | null
  flagNotes?: string | null
  specialRequests?: string | null
  createdAt?: string
}

export interface BookingNote {
  id: string
  category: NoteCategory | string
  text: string
  byName: string
  createdAt: string
}

export interface BookingActivity {
  id: string
  actorName: string
  action: string
  details: string | null
  createdAt: string
  bookingId?: string
  bookingRef?: string
  guestName?: string | null
}

export interface BookingExtension {
  id: string
  oldCheckOutAt: string
  newCheckOutAt: string
  hoursAdded: number
  amountPaise: number
  gstPaise: number
  actor: string
  createdAt: string
}

export interface DeskPayment {
  id: string
  method: DeskPaymentMethod
  amountPaise: number
  reference: string | null
  takenByName: string
  createdAt: string
}

export interface BookingDetail extends DeskBooking {
  notes: BookingNote[]
  activity: BookingActivity[]
  extensions: BookingExtension[]
  deskPayments: DeskPayment[]
  flags?: Record<string, unknown>
}

export interface BookingsQuery {
  status?: string
  source?: BookingSource
  q?: string
  date?: string
  page?: number
  limit?: number
}

export interface BookingsPage {
  items: DeskBooking[]
  total: number
  page: number
  limit: number
}

export interface Handover {
  id: string
  fromUserId: string
  fromName: string
  text: string
  cashPaise: number
  upiPaise: number
  cardPaise: number
  acknowledgedByUserId: string | null
  acknowledgedByName: string | null
  acknowledgedAt: string | null
  createdAt: string
}

export interface FreeNowRow {
  roomTypeId: string
  type: RoomTypeKey
  sellable: number
  inUse: number
  free: number
}

export interface DeskToday {
  now: string
  businessDate: string
  arrivals: DeskBooking[]
  inHouse: DeskBooking[]
  departures: DeskBooking[]
  overdue: DeskBooking[]
  noShows: DeskBooking[]
  attention: unknown[]
  formCDue: number
  freeNow: FreeNowRow[]
  latestHandover: Handover | null
  counts: Record<string, number>
  revenueTodayPaise: number | null
}

export interface FreeRoomRow {
  roomTypeId: string
  type: RoomTypeKey
  sellable: number
  free: number
  available: boolean
  quote: Quote | null
}

export interface TimelineBooking {
  id: string
  ref: string
  guestName: string | null
  start: string
  end: string
  blockedUntil: string
  status: OwnerBookingStatus
  roomNumber: string | null
}

export interface TimelineRoomType {
  roomTypeId: string
  type: RoomTypeKey
  count: number
  outOfOrder: number
  outOfOrderReason?: string | null
  paused: boolean
  hours: { at: string; free: number }[]
  bookings: TimelineBooking[]
}

export interface DeskTimeline {
  date: string
  window: { from: string; to: string }
  roomTypes: TimelineRoomType[]
}

export interface DayCloseTotals {
  checkIns: number
  checkOuts: number
  noShows: number
  walkIns: number
  cancellations: number
  deskCashPaise: number
  deskUpiPaise: number
  deskCardPaise: number
  appRevenuePaise: number | null
}

export interface DayClosePreview {
  date: string
  closed: boolean
  closedBy: string | null
  closedAt: string | null
  totals: DayCloseTotals
  openItems: { inHouse: number; overdue: number; formCPending: number }
}

export interface GuestRegisterRow {
  bookingId?: string
  bookingRef: string
  guestName: string | null
  guestPhone: string | null
  roomNumber: string | null
  checkedInAt: string | null
  checkedOutAt: string | null
  guestIdType: GuestIdType | null
  guestIdMasked: string | null
  nationality: string | null
  formCStatus: FormCStatus
  formCRef: string | null
  source: BookingSource
}

export interface CheckInBody {
  qrCode?: string
  roomNumber: string
  guestIdType: GuestIdType
  guestIdLast4?: string
  nationality: string
  guestCount: number
  idSeen: boolean
}

export interface DeskPaymentInput {
  method: DeskPaymentMethod
  reference?: string
}

export interface WalkInBody {
  roomTypeId: string
  hours: number
  guestName: string
  guestPhone: string
  guestCount: number
  guestIdType: GuestIdType
  guestIdLast4?: string
  nationality: string
  idSeen: boolean
  roomNumber: string
  payment: DeskPaymentInput
}

export interface ExtensionQuote extends Partial<Quote> {
  hours: number
  available: boolean
  newCheckOutAt?: string
  amountPaise?: number
  totalPaise?: number
  message?: string
}

const base = (pid: string) => `/owner/properties/${pid}`
const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data)

export const deskApi = {
  today: (pid: string) => data(api.get<DeskToday>(`${base(pid)}/desk/today`)),

  search: (pid: string, q: string) =>
    data(api.get<DeskBooking[]>(`${base(pid)}/desk/search`, { params: { q } })),

  scan: (pid: string, qrCode: string) =>
    data(api.post<{ booking: DeskBooking }>(`${base(pid)}/desk/scan`, { qrCode })),

  freeRooms: (pid: string, hours: number, from?: string) =>
    data(api.get<FreeRoomRow[]>(`${base(pid)}/desk/free-rooms`, { params: { hours, ...(from ? { from } : {}) } })),

  walkIn: (pid: string, body: WalkInBody) => data(api.post<DeskBooking>(`${base(pid)}/desk/walk-ins`, body)),

  timeline: (pid: string, date: string) =>
    data(api.get<DeskTimeline>(`${base(pid)}/desk/timeline`, { params: { date } })),

  handover: (pid: string) =>
    data(api.get<{ latest: Handover | null; myActions: BookingActivity[] }>(`${base(pid)}/desk/handover`)),
  saveHandover: (pid: string, text: string) => data(api.post<Handover>(`${base(pid)}/desk/handover`, { text })),
  ackHandover: (pid: string, id: string) => data(api.post<Handover>(`${base(pid)}/desk/handover/${id}/ack`)),

  dayClose: (pid: string, date: string) =>
    data(api.get<DayClosePreview>(`${base(pid)}/desk/day-close`, { params: { date } })),
  closeDay: (pid: string, date: string) => data(api.post<DayClosePreview>(`${base(pid)}/desk/day-close`, { date })),

  guestRegister: (pid: string, from: string, to: string) =>
    data(api.get<GuestRegisterRow[]>(`${base(pid)}/desk/guest-register`, { params: { from, to } })),

  // ── Bookings ──
  bookings: (pid: string, query: BookingsQuery) =>
    data(api.get<BookingsPage>(`${base(pid)}/bookings`, { params: query })),
  booking: (pid: string, id: string) => data(api.get<BookingDetail>(`${base(pid)}/bookings/${id}`)),

  checkIn: (pid: string, id: string, body: CheckInBody) =>
    data(api.post<DeskBooking>(`${base(pid)}/bookings/${id}/check-in`, body)),
  checkOut: (pid: string, id: string, early = false) =>
    data(api.post<DeskBooking>(`${base(pid)}/bookings/${id}/check-out`, early ? { early: true } : {})),
  noShow: (pid: string, id: string, reason?: string) =>
    data(api.post<DeskBooking>(`${base(pid)}/bookings/${id}/no-show`, reason ? { reason } : {})),
  reinstate: (pid: string, id: string, reason: string) =>
    data(api.post<DeskBooking>(`${base(pid)}/bookings/${id}/reinstate`, { reason })),
  cancel: (pid: string, id: string, reason: string) =>
    data(api.post<DeskBooking>(`${base(pid)}/bookings/${id}/cancel`, { reason })),
  addNote: (pid: string, id: string, category: NoteCategory, text: string) =>
    data(api.post<BookingNote>(`${base(pid)}/bookings/${id}/notes`, { category, text })),
  recordFormC: (pid: string, id: string, formCRef: string) =>
    data(api.patch<DeskBooking>(`${base(pid)}/bookings/${id}/form-c`, { formCRef })),
  extendQuote: (pid: string, id: string, hours: number) =>
    data(api.post<ExtensionQuote>(`${base(pid)}/bookings/${id}/extend/quote`, { hours })),
  extend: (pid: string, id: string, hours: number, payment: DeskPaymentInput) =>
    data(api.post<BookingExtension>(`${base(pid)}/bookings/${id}/extend`, { hours, payment })),

  // ── Rooms ──
  setOutOfOrder: (pid: string, roomId: string, count: number, reason?: string) =>
    data(api.patch(`${base(pid)}/rooms/${roomId}/out-of-order`, { count, ...(reason ? { reason } : {}) })),

  /** Public: the hotel's minimum and maximum stay for a room type (used by the walk-in hours list). */
  stayLimits: (pid: string, roomTypeId: string, date: string) =>
    data(api.get<{ minHours: number; maxHours: number }>(`/public/properties/${pid}/availability`, { params: { roomTypeId, date } })),
}

/** Query keys: everything for a property lives under ['desk', pid] so one invalidation refreshes the desk. */
export const deskKeys = {
  all: (pid: string | null) => ['desk', pid] as const,
  today: (pid: string | null) => ['desk', pid, 'today'] as const,
  search: (pid: string | null, q: string) => ['desk', pid, 'search', q] as const,
  freeRooms: (pid: string | null, hours: number, from?: string) => ['desk', pid, 'free-rooms', hours, from ?? 'now'] as const,
  timeline: (pid: string | null, date: string) => ['desk', pid, 'timeline', date] as const,
  handover: (pid: string | null) => ['desk', pid, 'handover'] as const,
  dayClose: (pid: string | null, date: string) => ['desk', pid, 'day-close', date] as const,
  register: (pid: string | null, from: string, to: string) => ['desk', pid, 'register', from, to] as const,
  bookings: (pid: string | null, q: BookingsQuery) => ['desk', pid, 'bookings', q] as const,
  booking: (pid: string | null, id: string) => ['desk', pid, 'booking', id] as const,
  stayLimits: (pid: string | null, roomTypeId: string) => ['desk', pid, 'stay-limits', roomTypeId] as const,
}
