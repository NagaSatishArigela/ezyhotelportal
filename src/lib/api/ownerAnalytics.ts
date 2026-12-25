import { api } from '../api'

/** Length-of-stay buckets, in the order the server sends and the page shows them. */
export const LENGTH_BUCKETS = ['<3h', '3–6h', '6–12h', '12–24h', 'multi-day'] as const
export type LengthBucket = (typeof LENGTH_BUCKETS)[number]

const BUCKET_LABEL: Record<LengthBucket, string> = {
  '<3h': 'Under 3 h',
  '3–6h': '3–6 h',
  '6–12h': '6–12 h',
  '12–24h': '12–24 h',
  'multi-day': 'Multi-day',
}

export interface LengthMixRow {
  bucket: string
  count: number
}

export interface LengthMixBucket {
  key: string
  label: string
  count: number
}

export interface OwnerAnalyticsTotals {
  bookings: number
  revenuePaise: number
  avgBookingValuePaise: number
  /** Average booked hours per stay (before extensions). */
  avgHoursPerStay?: number | null
  /** Hours guests stayed, summed over every room. */
  roomHoursSold?: number | null
  /** Hours rooms were on sale in the range. */
  roomHoursSellable?: number | null
}

export interface OwnerAnalytics {
  days: number
  totals: OwnerAnalyticsTotals
  byType: Record<string, number>
  byStatus: Record<string, number>
  /** One row per IST day (YYYY-MM-DD). */
  revenueByDay: { date: string; revenuePaise: number }[]
  lengthMix: LengthMixRow[]
}

/** Accept "3-6h" as well as "3–6h" (hyphen vs en dash) and any case. */
function canonicalBucket(raw: string): LengthBucket | null {
  const k = raw.trim().toLowerCase().replace(/-(?=\d)/g, '–').replace(/\s+/g, '')
  return (LENGTH_BUCKETS as readonly string[]).includes(k) ? (k as LengthBucket) : k === 'multiday' ? 'multi-day' : null
}

/**
 * The server's `lengthMix` (`[{ bucket, count }]`) as every bucket in a fixed
 * order, zero where the server sent none. Unknown buckets are kept at the end.
 */
export function normaliseLengthMix(raw: unknown): LengthMixBucket[] {
  const counts = new Map<string, number>()
  const extra: LengthMixBucket[] = []
  if (Array.isArray(raw)) {
    for (const row of raw) {
      if (!row || typeof row !== 'object') continue
      const r = row as Record<string, unknown>
      const name = typeof r.bucket === 'string' ? r.bucket : ''
      const count = Number(r.count ?? 0)
      if (!name || !Number.isFinite(count)) continue
      const key = canonicalBucket(name)
      if (key) counts.set(key, (counts.get(key) ?? 0) + count)
      else extra.push({ key: name, label: name, count })
    }
  }
  return [...LENGTH_BUCKETS.map((key) => ({ key, label: BUCKET_LABEL[key], count: counts.get(key) ?? 0 })), ...extra]
}

export const ownerAnalyticsApi = {
  get(propertyId: string, days = 30): Promise<OwnerAnalytics> {
    return api
      .get<OwnerAnalytics>(`/owner/properties/${propertyId}/analytics`, { params: { days } })
      .then((r) => r.data)
  },
}
