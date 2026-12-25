import type { DeskBooking, DeskToday, ExtensionQuote, FreeRoomRow } from '@/lib/api/desk'

// Desk fixtures for tests. Times are relative to "now" so statuses are stable.
const HOUR = 3_600_000
const iso = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString()

export function deskBooking(over: Partial<DeskBooking> = {}): DeskBooking {
  return {
    id: 'bk-1',
    bookingRef: 'EZ-48213',
    roomTypeId: 'rt-ac',
    roomType: 'ac',
    roomTypeName: 'AC Room',
    source: 'app',
    bookingType: 'hourly',
    checkInAt: iso(5 * 60_000),
    checkOutAt: iso(3 * HOUR),
    durationHours: 3,
    guestCount: 2,
    guestName: 'Ravi K',
    guestPhone: '9849066231',
    baseAmountPaise: 120000,
    gstAmountPaise: 6000,
    gstRatePct: 5,
    totalAmountPaise: 126000,
    status: 'confirmed',
    paymentStatus: 'success',
    paymentMethod: 'online',
    amountDuePaise: 0,
    roomNumber: null,
    formCStatus: 'not_needed',
    createdAt: iso(-24 * HOUR),
    ...over,
  }
}

export const freeRoomsFixture: FreeRoomRow[] = [
  {
    roomTypeId: 'rt-ac', type: 'ac', sellable: 6, free: 2, available: true, minHours: 2, maxHours: 168,
    quote: {
      hours: 3, fullDays: 0, extraHours: 3, basePaise: 120000, capApplied: false, label: '3 h', gstRatePct: 5,
      gstPaise: 6000, totalPaise: 126000, commissionPct: 0, commissionPaise: 0, ownerEarningsPaise: 120000, capFromHours: 7,
    },
  },
  { roomTypeId: 'rt-suite', type: 'suite', sellable: 2, free: 0, available: false, quote: null, minHours: 2, maxHours: 168 },
]

export function deskTodayFixture(): DeskToday {
  const inHouse = deskBooking({ id: 'bk-in', bookingRef: 'EZ-48131', guestName: 'Meera J', status: 'checked_in', roomNumber: '101', checkInAt: iso(-2 * HOUR), checkOutAt: iso(HOUR) })
  return {
    now: new Date().toISOString(),
    businessDate: new Date().toISOString().slice(0, 10),
    arrivals: [deskBooking()],
    inHouse: [inHouse],
    departures: [inHouse],
    overdue: [],
    noShows: [],
    attention: [],
    formCDue: 0,
    freeNow: [
      { roomTypeId: 'rt-ac', type: 'ac', sellable: 6, inUse: 1, free: 5 },
      { roomTypeId: 'rt-suite', type: 'suite', sellable: 2, inUse: 0, free: 2 },
    ],
    latestHandover: null,
    counts: {},
    revenueTodayPaise: null,
    requireGuestId: true,
    minBookingHours: 2,
    maxStayHours: 168,
  }
}

/** Extension quote for a 3-hour stay: ₹400 + 5% GST per extra hour, room free for 4 more hours. */
export function deskExtensionQuote(hours: number, maxHoursAvailable = 4): ExtensionQuote {
  return {
    hoursAdded: hours,
    newTotalHours: 3 + hours,
    amountPaise: hours * 40000,
    gstPaise: hours * 2000,
    totalPaise: hours * 42000,
    maxHoursAvailable,
    available: hours <= maxHoursAvailable,
    newCheckOutAt: iso((3 + hours) * HOUR),
  }
}
