import { useId, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Link } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CappedPricePreview } from '@/components/owner/CappedPricePreview'
import { useActiveProperty } from '@/hooks/useActiveProperty'
import { ownerRoomsApi, roomCountClashes, type OwnerRoom, type RoomCountClash } from '@/lib/api/ownerRooms'
import { ownerSettingsApi } from '@/lib/api/ownerSettings'
import { apiErrorMessage } from '@/lib/api/ownerPath'
import {
  ROOM_TYPE_ORDER,
  checkRoomRates,
  normaliseMinStay,
  paiseText,
  parseRupeeInput,
  roomTypeLabel,
  rupeesFromPaise,
} from '@/lib/pricing-rules'
import { fmtDateTimeIST, istDateString } from '@/lib/ist'
import { deskApi, deskKeys } from '@/lib/api/desk'
import { ErrorBlock, LoadingBlock, NoPropertyNotice, PageHeader, Panel, StatusChip } from './owner-ui'

function sortRooms(rooms: OwnerRoom[]): OwnerRoom[] {
  const order = (t: string) => {
    const i = ROOM_TYPE_ORDER.indexOf(t as (typeof ROOM_TYPE_ORDER)[number])
    return i < 0 ? 99 : i
  }
  return [...rooms].sort((a, b) => order(a.type) - order(b.type))
}

function sellingStatus(room: OwnerRoom): { label: string; tone: 'green' | 'grey' | 'amber' } {
  if (room.isPaused) return { label: 'Paused', tone: 'grey' }
  const sellable = room.count - (room.outOfOrderCount ?? 0)
  if (sellable <= 0) return { label: 'No rooms on sale', tone: 'amber' }
  return { label: 'Selling', tone: 'green' }
}

// ── Editor ──────────────────────────────────────────────────────────────────

interface EditorProps {
  propertyId: string
  room: OwnerRoom
  minBookingHours: number
  onDone: () => void
}

function RoomEditor({ propertyId, room, minBookingHours, onDone }: EditorProps) {
  const qc = useQueryClient()
  const uid = useId()
  const [count, setCount] = useState(String(room.count))
  const [hourly, setHourly] = useState(room.hourlyRatePaise != null ? String(rupeesFromPaise(room.hourlyRatePaise)) : '')
  const [fullday, setFullday] = useState(room.fulldayRatePaise != null ? String(rupeesFromPaise(room.fulldayRatePaise)) : '')
  const [occupancy, setOccupancy] = useState(String(room.maxOccupancy ?? 2))
  const [clash, setClash] = useState<{ message: string; clashes: RoomCountClash[] } | null>(null)

  const hourlyN = parseRupeeInput(hourly)
  const fulldayN = parseRupeeInput(fullday)
  const countN = parseRupeeInput(count)
  const occN = parseRupeeInput(occupancy)

  const rates = checkRoomRates(
    { hourly: hourlyN, fullday: fulldayN },
    undefined,
    { requireHourly: room.hourlyRatePaise != null, requireFullday: room.fulldayRatePaise != null },
  )
  const outOfOrder = room.outOfOrderCount ?? 0
  const countError =
    countN == null || !Number.isInteger(countN) || countN < 0 || countN > 500
      ? 'Enter a whole number of rooms from 0 to 500.'
      : countN < outOfOrder
        ? `${outOfOrder} room${outOfOrder === 1 ? ' is' : 's are'} out of order. Put them back in service on the Availability page first.`
        : undefined
  const occError = occN == null || !Number.isInteger(occN) || occN < 1 || occN > 20 ? 'Enter 1 to 20 guests.' : undefined
  const valid = rates.valid && !countError && !occError

  const save = useMutation({
    mutationFn: () =>
      ownerRoomsApi.update(propertyId, room.id, {
        count: countN ?? undefined,
        hourlyRate: hourlyN ?? undefined,
        fulldayRate: fulldayN ?? undefined,
        maxOccupancy: occN ?? undefined,
      }),
    onSuccess: () => {
      toast.success(`${roomTypeLabel(room.type)} rooms updated. New prices apply to new bookings.`)
      qc.invalidateQueries({ queryKey: ['owner-rooms', propertyId] })
      onDone()
    },
    onError: (err) => {
      const c = roomCountClashes(err)
      if (c) { setClash(c); return }
      toast.error(apiErrorMessage(err, 'Could not save this room type. Check the values and try again.'))
    },
  })

  const field = (name: string) => `${uid}-${name}`
  const errId = (name: string) => `${uid}-${name}-error`

  return (
    <form
      className="mt-4 space-y-4 border-t border-border pt-4"
      onSubmit={(e) => { e.preventDefault(); setClash(null); if (valid) save.mutate() }}
      noValidate
      aria-label={`Edit ${roomTypeLabel(room.type)} rooms`}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor={field('count')} className="block text-sm font-semibold text-navy-700">Number of rooms</label>
          <Input id={field('count')} className="mt-1.5" type="number" inputMode="numeric" min={0} max={500} value={count}
            onChange={(e) => { setCount(e.target.value); setClash(null) }}
            aria-invalid={!!countError} aria-describedby={countError ? errId('count') : undefined} />
          {countError && <p id={errId('count')} role="alert" className="mt-1 text-xs text-error-700">{countError}</p>}
        </div>
        <div>
          <label htmlFor={field('hourly')} className="block text-sm font-semibold text-navy-700">Hourly rate (₹)</label>
          <Input id={field('hourly')} className="mt-1.5" type="number" inputMode="numeric" min={100} max={5000} step={1} value={hourly}
            onChange={(e) => setHourly(e.target.value)} placeholder="₹100 – ₹5,000"
            aria-invalid={!!rates.hourly} aria-describedby={rates.hourly ? errId('hourly') : undefined} />
          {rates.hourly && <p id={errId('hourly')} role="alert" className="mt-1 text-xs text-error-700">{rates.hourly}</p>}
        </div>
        <div>
          <label htmlFor={field('fullday')} className="block text-sm font-semibold text-navy-700">Full-day price (₹)</label>
          <Input id={field('fullday')} className="mt-1.5" type="number" inputMode="numeric" min={0} step={1} value={fullday}
            onChange={(e) => setFullday(e.target.value)} placeholder="At least 4× hourly"
            aria-invalid={!!rates.fullday} aria-describedby={rates.fullday ? errId('fullday') : undefined} />
          {rates.fullday && <p id={errId('fullday')} role="alert" className="mt-1 text-xs text-error-700">{rates.fullday}</p>}
        </div>
        <div>
          <label htmlFor={field('occ')} className="block text-sm font-semibold text-navy-700">Max guests per room</label>
          <Input id={field('occ')} className="mt-1.5" type="number" inputMode="numeric" min={1} max={20} value={occupancy}
            onChange={(e) => setOccupancy(e.target.value)}
            aria-invalid={!!occError} aria-describedby={occError ? errId('occ') : undefined} />
          {occError && <p id={errId('occ')} role="alert" className="mt-1 text-xs text-error-700">{occError}</p>}
        </div>
      </div>
      {rates.form && <p role="alert" className="text-sm text-error-700">{rates.form}</p>}

      <CappedPricePreview
        hourlyRupees={hourlyN}
        fulldayRupees={fulldayN}
        minBookingHours={minBookingHours}
        valid={rates.valid}
        idPrefix={`preview-${room.type}`}
      />

      {clash && (
        <div role="alert" className="rounded-[12px] bg-error-50 p-4 text-sm text-error-700" data-testid="room-count-clash">
          <p className="font-semibold">{clash.message}</p>
          {clash.clashes.length > 0 && (
            <>
              <p className="mt-1">Keep at least enough rooms for these bookings, or cancel them first:</p>
              <ul className="mt-2 space-y-1">
                {clash.clashes.map((c) => (
                  <li key={c.bookingRef} className="flex flex-wrap gap-x-2">
                    <span className="font-mono font-bold">{c.bookingRef}</span>
                    <span>{fmtDateTimeIST(c.checkInAt)} → {fmtDateTimeIST(c.checkOutAt)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={onDone}>Cancel</Button>
        <Button type="submit" disabled={!valid} loading={save.isPending} className="bg-[#C74800] hover:bg-primary-700">
          Save {roomTypeLabel(room.type)}
        </Button>
      </div>
    </form>
  )
}

// ── Card ────────────────────────────────────────────────────────────────────

function RoomTypeCard({ propertyId, room, canEdit, minBookingHours }: {
  propertyId: string
  room: OwnerRoom
  canEdit: boolean
  minBookingHours: number
}) {
  const qc = useQueryClient()
  const [editing, setEditing] = useState(false)
  const status = sellingStatus(room)
  const label = roomTypeLabel(room.type)

  const pause = useMutation({
    mutationFn: (paused: boolean) => ownerRoomsApi.setPaused(propertyId, room.id, paused),
    onSuccess: (_d, paused) => {
      toast.success(paused ? `${label} rooms are off sale. Existing bookings stay.` : `${label} rooms are on sale again.`)
      qc.invalidateQueries({ queryKey: ['owner-rooms', propertyId] })
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Could not change sales for this room type.')),
  })

  return (
    <article className="rounded-[12px] border border-border bg-white p-4" data-testid={`room-card-${room.type}`} aria-label={`${label} rooms`}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-[180px] flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-[15px] font-bold text-navy-900">{label}</h2>
            <StatusChip tone={status.tone}>{status.label}</StatusChip>
          </div>
          {room.outOfOrderReason && (room.outOfOrderCount ?? 0) > 0 && (
            <p className="mt-1 text-xs text-[#92400E]">Out of order: {room.outOfOrderReason}</p>
          )}
        </div>
        <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <div><dt className="text-navy-600">Rooms</dt><dd className="font-bold text-navy-900">{room.count}</dd></div>
          <div><dt className="text-navy-600">Out of order</dt><dd className="font-bold text-navy-900">{room.outOfOrderCount ?? 0}</dd></div>
          <div><dt className="text-navy-600">Per hour</dt><dd className="font-bold text-navy-900">{room.hourlyRatePaise != null ? paiseText(room.hourlyRatePaise) : '—'}</dd></div>
          <div><dt className="text-navy-600">Full day</dt><dd className="font-bold text-navy-900">{room.fulldayRatePaise != null ? paiseText(room.fulldayRatePaise) : '—'}</dd></div>
          <div><dt className="text-navy-600">Guests</dt><dd className="font-bold text-navy-900">{room.maxOccupancy ?? '—'}</dd></div>
        </dl>
        {canEdit && !editing && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setEditing(true)} aria-label={`Edit ${label} rooms and prices`}>Edit</Button>
            {room.isPaused ? (
              <Button variant="outline" size="sm" loading={pause.isPending} onClick={() => pause.mutate(false)}>Resume selling</Button>
            ) : (
              <Button variant="ghost" size="sm" loading={pause.isPending} onClick={() => pause.mutate(true)} className="text-[#9A3800] underline">
                Stop selling
              </Button>
            )}
          </div>
        )}
      </div>
      {editing && (
        <RoomEditor propertyId={propertyId} room={room} minBookingHours={minBookingHours} onDone={() => setEditing(false)} />
      )}
    </article>
  )
}

// ── Page ────────────────────────────────────────────────────────────────────

export function OwnerRoomsPage() {
  const { propertyId, isOwner } = useActiveProperty()
  const { data: rooms, isLoading, isError } = useQuery({
    queryKey: ['owner-rooms', propertyId],
    queryFn: () => ownerRoomsApi.list(propertyId as string),
    enabled: !!propertyId,
  })
  // Hotel minimum stay feeds the preview; settings are owner-only on the server.
  const { data: settings } = useQuery({
    queryKey: ['owner-settings', propertyId],
    queryFn: () => ownerSettingsApi.get(propertyId as string),
    enabled: !!propertyId && isOwner,
  })
  // Managers can't read settings: the public stay limits carry the same minimum.
  const firstRoomId = rooms?.[0]?.id
  const { data: limits } = useQuery({
    queryKey: deskKeys.stayLimits(propertyId, firstRoomId ?? ''),
    queryFn: () => deskApi.stayLimits(propertyId as string, firstRoomId as string, istDateString()),
    enabled: !!propertyId && !isOwner && !!firstRoomId,
  })

  if (!propertyId) return <NoPropertyNotice />

  const minStay = normaliseMinStay(isOwner ? settings?.minBookingHours : limits?.minHours)
  const list = sortRooms(rooms ?? [])

  return (
    <div className="space-y-5">
      <PageHeader
        title="Rooms & pricing"
        subtitle={isOwner
          ? 'Set an hourly rate and a full-day price for each room type. Guests pay by the hour, and never more than the full-day price for a stay under 24 hours. Price and count changes apply to new bookings straight away.'
          : 'You can see the prices guests pay. Only the owner can change prices, room counts or stop sales.'}
      />

      {!isOwner && (
        <Panel className="text-sm text-navy-700">
          To take a room off sale for repairs, use <Link to="/owner/availability" className="font-semibold text-[#9A3800] underline">Availability</Link> and mark it out of order.
        </Panel>
      )}

      {isLoading ? (
        <LoadingBlock label="Loading room types" />
      ) : isError ? (
        <ErrorBlock>Could not load your room types. Refresh the page to try again.</ErrorBlock>
      ) : (
        <Panel>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-navy-900">Room types and prices</h2>
              <p className="mt-1 text-sm text-navy-600">
                Room types are fixed: AC, Non-AC, Suite and Dorm. Minimum stay at this hotel: {minStay} hour{minStay === 1 ? '' : 's'}
                {isOwner && <> (change it in <Link to="/owner/settings" className="font-semibold text-[#9A3800] underline">Settings</Link>)</>}.
              </p>
            </div>
          </div>
          <div className="space-y-3">
            {list.map((room) => (
              <RoomTypeCard key={room.id} propertyId={propertyId} room={room} canEdit={isOwner} minBookingHours={minStay} />
            ))}
            {list.length === 0 && (
              <p className="rounded-[12px] border border-dashed border-border p-10 text-center text-sm text-navy-500">
                No room types on this property yet. They are added during property setup.
              </p>
            )}
          </div>
        </Panel>
      )}
    </div>
  )
}
