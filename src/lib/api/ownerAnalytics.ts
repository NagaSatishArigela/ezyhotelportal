import { api } from '../api'

/** One length-of-stay bucket (plan §4: 3–6h, 6–12h, 12–24h, multi-day). */
export interface LengthMixBucket {
  key: string
  label: string
  count: number
}

export interface OwnerAnalytics {
  days: number
  totals: { bookings: number; revenuePaise: number; avgBookingValuePaise: number }
  byType: Record<string, number>
  byStatus: Record<string, number>
  /** One row per IST day (YYYY-MM-DD). */
  revenueByDay: { date: string; revenuePaise: number }[]
  // ── M11 (optional until the server branch lands) ──
  lengthMix?: unknown
  avgHoursPerStay?: number | null
  roomHoursSold?: number | null
  roomHoursSellable?: number | null
}

const BUCKET_LABELS: Record<string, string> = {
  under_3h: 'Under 3 h',
  h1_3: '1–3 h',
  h3_6: '3–6 h',
  h6_12: '6–12 h',
  h12_24: '12–24 h',
  multi_day: 'Multi-day',
  multiday: 'Multi-day',
  '3-6': '3–6 h',
  '6-12': '6–12 h',
  '12-24': '12–24 h',
  '24+': 'Multi-day',
}

function bucketLabel(key: string): string {
  return BUCKET_LABELS[key] ?? key.replace(/_/g, ' ')
}

/**
 * The server's `lengthMix` shape isn't pinned in the contract, so accept an
 * array of `{ key|bucket, label?, count }` or a `{ key: count }` record.
 */
export function normaliseLengthMix(raw: unknown): LengthMixBucket[] {
  if (Array.isArray(raw)) {
    return raw.flatMap((row): LengthMixBucket[] => {
      if (!row || typeof row !== 'object') return []
      const r = row as Record<string, unknown>
      const key = String(r.key ?? r.bucket ?? r.label ?? '')
      const count = Number(r.count ?? r.bookings ?? 0)
      if (!key || Number.isNaN(count)) return []
      return [{ key, label: typeof r.label === 'string' ? r.label : bucketLabel(key), count }]
    })
  }
  if (raw && typeof raw === 'object') {
    return Object.entries(raw as Record<string, unknown>)
      .filter(([, v]) => typeof v === 'number')
      .map(([key, v]) => ({ key, label: bucketLabel(key), count: v as number }))
  }
  return []
}

export const ownerAnalyticsApi = {
  get(propertyId: string, days = 30): Promise<OwnerAnalytics> {
    return api
      .get<OwnerAnalytics>(`/owner/properties/${propertyId}/analytics`, { params: { days } })
      .then((r) => r.data)
  },
}
