/** India Standard Time helpers. The desk always works in IST, whatever the PC clock zone is. */

export const IST_TZ = 'Asia/Kolkata'
const IST_OFFSET_MIN = 330

function parts(d: Date, opts: Intl.DateTimeFormatOptions): Record<string, string> {
  const out: Record<string, string> = {}
  for (const p of new Intl.DateTimeFormat('en-GB', { timeZone: IST_TZ, ...opts }).formatToParts(d)) {
    out[p.type] = p.value
  }
  return out
}

function toDate(v: Date | string | number): Date {
  return v instanceof Date ? v : new Date(v)
}

/** Calendar date in IST as YYYY-MM-DD (never toISOString, which is UTC). */
export function istDateString(at: Date | string | number = new Date()): string {
  const p = parts(toDate(at), { year: 'numeric', month: '2-digit', day: '2-digit' })
  return `${p.year}-${p.month}-${p.day}`
}

/** "7:15 PM" */
export function formatISTTime(at: Date | string | number): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TZ, hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(toDate(at)).replace(/\s?(am|pm)$/i, (m) => ' ' + m.trim().toUpperCase())
}

/** "Sun, 6 Dec" */
export function formatISTDay(at: Date | string | number): string {
  const p = parts(toDate(at), { weekday: 'short', day: 'numeric', month: 'short' })
  return `${p.weekday}, ${p.day} ${p.month}`
}

/** "Sun, 6 Dec · 7:15 PM IST" */
export function formatISTClock(at: Date | string | number = new Date()): string {
  return `${formatISTDay(at)} · ${formatISTTime(at)} IST`
}

/** "6 Dec, 7:15 PM" */
export function formatISTDateTime(at: Date | string | number): string {
  const p = parts(toDate(at), { day: 'numeric', month: 'short' })
  return `${p.day} ${p.month}, ${formatISTTime(at)}`
}

/** "7:15 PM" when it's on the same IST day as `ref`, else "7 Dec, 7:15 PM". */
export function formatISTTimeSmart(at: Date | string | number, ref: Date | string | number = new Date()): string {
  return istDateString(at) === istDateString(ref) ? formatISTTime(at) : formatISTDateTime(at)
}

/** ISO instant for an IST wall-clock time on a date: ("2026-12-06", "19:30") → 2026-12-06T19:30:00+05:30 */
export function istToISO(date: string, hhmm: string): string {
  return new Date(`${date}T${hhmm.length === 5 ? hhmm + ':00' : hhmm}+05:30`).toISOString()
}

/** Minutes after IST midnight of `date` (can be negative or > 1440). */
export function istMinutesFrom(date: string, at: Date | string | number): number {
  const midnight = new Date(`${date}T00:00:00+05:30`).getTime()
  return (toDate(at).getTime() - midnight) / 60_000
}

/** Add whole days to a YYYY-MM-DD string. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00+05:30`)
  d.setTime(d.getTime() + days * 86_400_000)
  return istDateString(d)
}

/** IST wall clock as "HH:MM" (24 h). */
export function istHHMM(at: Date | string | number = new Date()): string {
  const p = parts(toDate(at), { hour: '2-digit', minute: '2-digit', hour12: false })
  const hh = p.hour === '24' ? '00' : p.hour
  return `${hh}:${p.minute}`
}

/** "2h 15m", "45m" */
export function formatDuration(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000))
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  return `${h}h${m % 60 ? ` ${m % 60}m` : ''}`
}

/** "5 h", "1 day", "1 day + 2 h", "3 days" */
export function stayLabel(hours: number): string {
  if (hours < 24) return `${hours} h`
  const days = Math.floor(hours / 24)
  const extra = hours % 24
  return `${days} day${days === 1 ? '' : 's'}${extra ? ` + ${extra} h` : ''}`
}

export { IST_OFFSET_MIN }

// ── Owner-page helpers (merged from the owner team) ─────────────────────────

export const IST_OFFSET_MINUTES = IST_OFFSET_MIN

/** "12 Dec, 2:30 pm" in IST. */
export function fmtDateTimeIST(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    timeZone: IST_TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true,
  })
}

/** "12 Dec 2026" in IST. */
export function fmtDateIST(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', { timeZone: IST_TZ, day: 'numeric', month: 'short', year: 'numeric' })
}

/** IST calendar date (YYYY-MM-DD) of an instant. */
export function istDate(at: Date = new Date()): string {
  return istDateString(at)
}

/** "Mon 7" for a YYYY-MM-DD day label. */
export function shortDayLabel(ymd: string): string {
  return new Date(`${ymd}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', weekday: 'short', day: 'numeric' })
}
