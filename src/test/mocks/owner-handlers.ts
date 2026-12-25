import { http, HttpResponse } from 'msw'

/**
 * MSW handlers for the owner flows (M11 contract): pricing preview, rooms,
 * settings, team and invites, protected documents, analytics.
 * Spread into handlers.ts; tests override single routes with server.use().
 */

const GST_LOW = 5
const COMMISSION = 15

/** Same capped rule as the server: min(H × hourly, day) under 24 h. */
export function mockQuote(hourlyPaise: number | undefined, dayPaise: number | undefined, hours: number) {
  const fullDays = Math.floor(hours / 24)
  const extraHours = hours % 24
  const hourly = hourlyPaise ?? 0
  const day = dayPaise ?? hourly * 24
  const extraUncapped = extraHours * hourly
  const basePaise = fullDays * day + Math.min(extraUncapped, day)
  const capApplied = extraUncapped > day
  const gstPaise = Math.round((basePaise * GST_LOW) / 100)
  const commissionPaise = Math.round((basePaise * COMMISSION) / 100)
  const capFromHours = hourlyPaise && dayPaise ? Math.ceil(dayPaise / hourlyPaise) : null
  return {
    hours, fullDays, extraHours, basePaise, capApplied,
    label: hours >= 24 ? 'fullday' : 'hourly',
    gstRatePct: GST_LOW, gstPaise, totalPaise: basePaise + gstPaise,
    commissionPct: COMMISSION, commissionPaise, ownerEarningsPaise: basePaise - commissionPaise,
    capFromHours: capFromHours != null && capFromHours < 24 ? capFromHours : null,
  }
}

export const ownerSettingsFixture = {
  defaultCheckinTime: '12:00',
  defaultCheckoutTime: '11:00',
  minBookingHours: 3,
  isActive: true,
  houseRules: null,
  cleaningBufferMinutes: 30,
  checkinFrom: '06:00',
  checkinTo: '22:00',
  nightDesk: false,
  requireGuestId: true,
  managersSeeRevenue: false,
  couplesWelcome: true,
  localIdAccepted: false,
  minGuestAge: 18,
  dailyReportEmail: true,
  whatsappAlerts: true,
}

export const ownerRoomsFixture = [
  { id: 'rt-ac', type: 'ac', count: 10, hourlyRatePaise: 30000, fulldayRatePaise: 240000, maxOccupancy: 2, outOfOrderCount: 1, outOfOrderReason: 'AC repair in 106', isPaused: false },
  { id: 'rt-suite', type: 'suite', count: 2, hourlyRatePaise: 90000, fulldayRatePaise: 600000, maxOccupancy: 3, outOfOrderCount: 0, outOfOrderReason: null, isPaused: true },
]

/** GET /owner/properties/:id/price-rules — festival prices, none set yet. */
export const festivalPricesFixture = {
  today: '2027-01-01',
  maxRaisePct: 50,
  presetPercents: [10, 20, 30],
  defaultPresetPercent: 10,
  rules: [] as unknown[],
  presets: [
    { key: 'holi-2027', name: 'Holi 2027', startsOn: '2027-03-21', endsOn: '2027-03-23', ruleId: null, enabled: false },
    { key: 'diwali-2027', name: 'Diwali 2027', startsOn: '2027-10-27', endsOn: '2027-10-31', ruleId: null, enabled: false },
  ],
  roomTypes: [{ id: 'rt-1', name: 'AC room', hourlyRatePaise: 20_000, fulldayRatePaise: 100_000 }],
}

export const ownerHandlers = [
  // ── Pricing ────────────────────────────────────────────────────────────────
  http.post('/api/pricing/preview', async ({ request }) => {
    const body = await request.json() as { hourlyRatePaise?: number; fulldayRatePaise?: number; hours: number[] }
    const quotes = body.hours.map((h) => mockQuote(body.hourlyRatePaise, body.fulldayRatePaise, h))
    return HttpResponse.json({ errors: [], capFromHours: quotes[0]?.capFromHours ?? null, quotes })
  }),

  // ── Rooms ──────────────────────────────────────────────────────────────────
  http.get('/api/properties/:pid/rooms', () => HttpResponse.json(ownerRoomsFixture)),
  http.patch('/api/properties/:pid/rooms/:roomId', async ({ params, request }) => {
    const body = await request.json() as { count?: number }
    const room = ownerRoomsFixture.find((r) => r.id === params.roomId) ?? ownerRoomsFixture[0]
    if (typeof body.count === 'number' && body.count < 2) {
      return HttpResponse.json({
        success: false,
        statusCode: 409,
        error: {
          message: 'Future bookings still need 2 rooms of this type.',
          clashes: [{ bookingRef: 'EZ-10421', checkInAt: '2026-12-26T08:30:00Z', checkOutAt: '2026-12-26T14:30:00Z' }],
        },
      }, { status: 409 })
    }
    return HttpResponse.json({ ...room, ...body })
  }),
  http.patch('/api/owner/properties/:pid/rooms/:roomId/pause', async ({ params, request }) => {
    const body = await request.json() as { paused: boolean }
    const room = ownerRoomsFixture.find((r) => r.id === params.roomId) ?? ownerRoomsFixture[0]
    return HttpResponse.json({ ...room, isPaused: body.paused })
  }),

  // ── Settings ───────────────────────────────────────────────────────────────
  http.get('/api/properties/:pid/settings', () => HttpResponse.json(ownerSettingsFixture)),
  http.get('/api/owner/properties/:pid/price-rules', () => HttpResponse.json(festivalPricesFixture)),
  http.patch('/api/properties/:pid/settings', async ({ request }) => {
    const body = await request.json() as Record<string, unknown>
    return HttpResponse.json({ ...ownerSettingsFixture, ...body })
  }),

  // ── Team ───────────────────────────────────────────────────────────────────
  http.get('/api/owner/properties/:pid/team', () => HttpResponse.json({
    members: [
      { userId: 'u-owner', name: 'Priya Singh', phone: '9876543211', email: 'approved@demo.com', role: 'OWNER', joinedAt: '2026-06-01T00:00:00Z' },
      { userId: 'u-mgr', name: 'Ravi Kumar', phone: '9848012345', email: null, role: 'MANAGER', joinedAt: '2026-11-02T00:00:00Z' },
    ],
    invites: [
      { id: 'inv-1', name: 'Anil', phone: '9000012345', email: null, role: 'STAFF', status: 'pending', expiresAt: '2026-12-31T00:00:00Z', createdAt: '2026-12-24T00:00:00Z' },
    ],
  })),
  http.post('/api/owner/properties/:pid/team/invites', async ({ request }) => {
    const body = await request.json() as { name: string; phone: string; email?: string; role: string }
    return HttpResponse.json({
      invite: { id: 'inv-new', ...body, email: body.email ?? null, status: 'pending', expiresAt: '2026-12-31T00:00:00Z', createdAt: '2026-12-24T00:00:00Z' },
      code: 'K7Q2M9XA',
    }, { status: 201 })
  }),
  http.delete('/api/owner/properties/:pid/team/invites/:inviteId', () => new HttpResponse(null, { status: 204 })),
  http.delete('/api/owner/properties/:pid/team/members/:userId', () => new HttpResponse(null, { status: 204 })),
  http.post('/api/team/invites/accept', () => HttpResponse.json({
    property: { id: 'prop-1', name: 'Sample Property', city: 'Hyderabad', status: 'approved', role: 'MANAGER', submissionRef: 'PPH-2026-00010', isActive: true },
  })),
  http.post('/api/auth/team-invite/register', async ({ request }) => {
    const body = await request.json() as { name: string; email: string }
    return HttpResponse.json({
      user: { id: 'u-new', name: body.name, phone: '9000012345', email: body.email, globalRole: 'USER' },
      tokens: { accessToken: 'mock.access', refreshToken: 'mock.refresh', tokenType: 'Bearer', expiresIn: 900 },
    })
  }),
  http.get('/api/me/properties', () => HttpResponse.json([
    { id: 'prop-1', name: 'The Grand Oasis', city: 'Bengaluru', status: 'approved', role: 'OWNER', submissionRef: 'PPH-2026-00001', isActive: true },
  ])),

  // ── Protected documents (bearer token required) ────────────────────────────
  http.get('/api/uploads/documents/:pid/:file', ({ request }) => {
    if (!request.headers.get('authorization')?.startsWith('Bearer ')) {
      return HttpResponse.json({ success: false, statusCode: 401, error: 'Unauthorized' }, { status: 401 })
    }
    return new HttpResponse(new Blob(['%PDF-1.4 mock'], { type: 'application/pdf' }), {
      headers: { 'Content-Type': 'application/pdf' },
    })
  }),

  // ── Analytics ──────────────────────────────────────────────────────────────
  http.get('/api/owner/properties/:pid/analytics', ({ request }) => {
    const days = Number(new URL(request.url).searchParams.get('days') ?? 30)
    return HttpResponse.json({
      days,
      totals: { bookings: 42, revenuePaise: 4186000, avgBookingValuePaise: 99667, avgHoursPerStay: 7.4, roomHoursSold: 1180, roomHoursSellable: 2016 },
      byType: { hourly: 36, fullday: 6 },
      byStatus: { completed: 30, confirmed: 12 },
      revenueByDay: [],
      lengthMix: [
        { bucket: '<3h', count: 0 },
        { bucket: '3–6h', count: 20 },
        { bucket: '6–12h', count: 12 },
        { bucket: '12–24h', count: 4 },
        { bucket: 'multi-day', count: 6 },
      ],
    })
  }),
]
