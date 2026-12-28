import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useActiveProperty } from '@/hooks/useActiveProperty'
import { useNow } from '@/hooks/useNow'
import { useDeskActions } from '@/components/desk/desk-actions-context'
import { ActionButton, Panel, SectionLabel, StatusPill, WalkInBadge } from '@/components/desk/DeskUi'
import { deskApi, deskKeys, type BookingDetail } from '@/lib/api/desk'
import { apiErrorMessage } from '@/lib/api-error'
import { idTypeLabel, inr, inrOrDash, noteCategoryLabel, paymentMethodLabel, roomTypeLabel } from '@/lib/desk/labels'
import { deskCan } from '@/lib/desk/allowed'
import { isDue, isLate, nextAction, paymentDetail } from '@/lib/desk/status'
import { formatISTDateTime, formatISTTime, formatISTTimeSmart, stayLabel } from '@/lib/ist'

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-t border-border py-2.5 sm:flex-row sm:gap-4">
      <dt className="w-40 shrink-0 text-[13px] font-semibold text-navy-600">{k}</dt>
      <dd className="m-0 text-sm text-navy-900">{children}</dd>
    </div>
  )
}

const secondaryBtn =
  'inline-flex min-h-11 items-center rounded-[10px] border border-navy-200 bg-white px-4 text-sm font-semibold text-navy-900 hover:bg-navy-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600'

export function BookingDetailPage({ bookingId }: { bookingId: string }) {
  const { propertyId } = useActiveProperty()
  const now = useNow()
  const { data, isLoading, isError, error } = useQuery({
    queryKey: deskKeys.booking(propertyId, bookingId),
    queryFn: () => deskApi.booking(propertyId as string, bookingId),
    enabled: !!propertyId,
  })

  return (
    <div className="flex flex-col gap-3.5">
      <Link to="/owner/bookings" className="text-sm font-semibold text-navy-900 underline decoration-navy-400 underline-offset-[3px]">
        ← All bookings
      </Link>
      {isLoading && <div className="h-64 animate-pulse rounded-xl bg-white" />}
      {isError && (
        <Panel className="p-6">
          <p role="alert" className="text-sm font-medium text-error-800">{apiErrorMessage(error, 'Could not load this booking.')}</p>
        </Panel>
      )}
      {data && <BookingView b={data} now={now} />}
    </div>
  )
}

function BookingView({ b, now }: { b: BookingDetail; now: number }) {
  const desk = useDeskActions()
  const { role } = useActiveProperty()
  const a = nextAction(b, now)
  // The server's allowedActions decide when present; else the booking's state and the role rules.
  const canNoShow = deskCan(b, 'no_show', role, now, isDue(b) && isLate(b, now))
  const canCancel = deskCan(b, 'cancel', role, now, isDue(b) || b.status === 'no_show')
  const canExtend = deskCan(b, 'extend', role, now, b.status === 'checked_in')
  const canNote = deskCan(b, 'note', role, now)
  const due = b.amountDuePaise ?? 0
  const canCollect = due > 0 && deskCan(b, 'collect', role, now)
  const formCDue = b.formCStatus === 'pending' && deskCan(b, 'form_c', role, now)
  const total = b.totalAmountPaise
  const base = b.baseAmountPaise ?? null
  const gst = b.gstAmountPaise ?? null
  const gstRate = b.gstRatePct != null ? Number(b.gstRatePct) : null
  const history = [...(b.activity ?? [])].sort((x, y) => y.createdAt.localeCompare(x.createdAt))
  const notes = [...(b.notes ?? [])].sort((x, y) => y.createdAt.localeCompare(x.createdAt))

  return (
    <div className="flex flex-wrap items-start gap-3.5">
      <Panel className="min-w-0 flex-[2_1_560px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl font-bold text-navy-900">{b.guestName ?? 'Guest'}</h2>
              <StatusPill booking={b} now={now} />
              {b.source === 'walk_in' && <WalkInBadge />}
              {b.isFlagged && (
                <span className="rounded-full bg-warning-50 px-2 py-0.5 text-[11px] font-bold text-warning-800" title={b.flagNotes ?? undefined}>
                  Flagged{b.flagType ? ` · ${b.flagType.replace(/_/g, ' ')}` : ''}
                </span>
              )}
            </div>
            <span className="font-mono text-[13px] text-navy-600">
              {b.bookingRef}{b.guestPhone ? ` · +91 ${b.guestPhone}` : ''}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {a && a.kind !== 'wait' && (
              <ActionButton tone={a.tone} onClick={() => desk.runNext(b)} className="min-h-11">{a.label}</ActionButton>
            )}
            {a && a.kind === 'wait' && <span className="self-center text-sm text-navy-600">{a.label}</span>}
            {canCollect && (
              <button type="button" className={`${secondaryBtn} border-warning-300 bg-warning-50 text-warning-800`} onClick={() => desk.collect(b)}>
                Collect {inr(due)}
              </button>
            )}
            {canExtend && <button type="button" className={secondaryBtn} onClick={() => desk.extendStay(b)}>Extend stay</button>}
            {canNoShow && <button type="button" className={secondaryBtn} onClick={() => desk.markNoShow(b)}>Mark as no-show</button>}
            {canNote && <button type="button" className={secondaryBtn} onClick={() => desk.addNote(b)}>Add note</button>}
            {formCDue && (
              <button type="button" className={secondaryBtn} onClick={() => desk.recordFormC({ bookingId: b.id, bookingRef: b.bookingRef, guestName: b.guestName })}>
                Record Form C
              </button>
            )}
            {canCancel && (
              <button type="button" className={`${secondaryBtn} text-error-700`} onClick={() => desk.cancelRefund(b)}>Cancel and refund</button>
            )}
          </div>
        </div>

        <dl className="mt-4">
          <Row k="Room type">{roomTypeLabel(b.roomType, b.roomTypeName)}</Row>
          <Row k="Room number">{b.roomNumber || 'Not assigned yet'}</Row>
          <Row k="Length">
            {formatISTTimeSmart(b.checkInAt, now)} – {formatISTTimeSmart(b.checkOutAt, b.checkInAt)} · {b.stayLabel ?? stayLabel(b.durationHours)}
          </Row>
          <Row k="Adults">{b.guestCount}</Row>
          <Row k="Guest ID">
            {b.guestIdType
              ? `${idTypeLabel(b.guestIdType)} ${b.guestIdMasked ?? ''} · ${b.nationality ?? '—'}`
              : 'Not recorded yet — taken at check-in'}
            {b.formCStatus === 'pending' && <span className="ml-2 font-semibold text-error-700">Form C due within 24h of check-in</span>}
            {b.formCStatus === 'filed' && <span className="ml-2 text-navy-600">Form C submitted · {b.formCRef}</span>}
          </Row>
          {b.checkedInAt && <Row k="Checked in">{formatISTDateTime(b.checkedInAt)}</Row>}
          {b.checkedOutAt && <Row k="Checked out">{formatISTDateTime(b.checkedOutAt)}</Row>}
          <Row k="Room charge">{base != null ? inr(base) : '—'}</Row>
          <Row k="GST">{gst != null ? `${inr(gst)}${gstRate != null ? ` (${gstRate}%)` : ''}` : '—'}</Row>
          {b.gstPaidBy && (
            <Row k="GST paid by">{b.gstPaidBy === 'hotel' ? 'This hotel' : 'EzyHotels, for the hotel (section 9(5))'}</Row>
          )}
          <Row k="Total"><b>{inrOrDash(total)}</b></Row>
          <Row k="Payment">{paymentDetail(b)}</Row>
          {b.paymentMethod && <Row k="Paid by">{paymentMethodLabel(b.paymentMethod)}</Row>}
          {due > 0 && <Row k="Still to collect"><b className="text-warning-800">{inr(due)}</b></Row>}
          {b.specialRequests && <Row k="Guest request">{b.specialRequests}</Row>}
        </dl>

        {(b.extensions?.length ?? 0) > 0 && (
          <div className="mt-5">
            <SectionLabel>Extensions</SectionLabel>
            <ul className="mt-2 flex flex-col gap-1.5">
              {b.extensions.map((x) => (
                <li key={x.id} className="text-sm text-navy-800">
                  +{x.hoursAdded} h · until {formatISTTimeSmart(x.newCheckOutAt, x.oldCheckOutAt)} · {inr(x.amountPaise + (x.gstPaise ?? 0))}
                  <span className="text-navy-600"> · {formatISTDateTime(x.createdAt)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {(b.deskPayments?.length ?? 0) > 0 && (
          <div className="mt-5">
            <SectionLabel>Desk payments</SectionLabel>
            <ul className="mt-2 flex flex-col gap-1.5">
              {b.deskPayments.map((p) => (
                <li key={p.id} className="text-sm text-navy-800">
                  {inr(p.amountPaise)} · {paymentMethodLabel(p.method)}{p.reference ? ` · ref ${p.reference}` : ''}
                  <span className="text-navy-600"> · {p.takenByName} · {formatISTDateTime(p.createdAt)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Panel>

      <div className="flex min-w-[280px] flex-[1_1_320px] flex-col gap-3.5">
        <Panel className="p-5">
          <h3 className="font-display text-base font-semibold text-navy-900">Notes</h3>
          {notes.length === 0 ? (
            <p className="mt-2 text-sm text-navy-600">No notes yet. Use “Add note” for complaints, damage, lost items or police visits.</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-2.5">
              {notes.map((n) => (
                <li key={n.id} className="text-sm">
                  <b className="text-navy-900">{noteCategoryLabel(n.category)}</b>
                  <span className="text-navy-800"> · {n.text}</span>
                  <div className="text-xs text-navy-600">{n.byName} · {formatISTDateTime(n.createdAt)}</div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel className="p-5">
          <h3 className="font-display text-base font-semibold text-navy-900">History</h3>
          {history.length === 0 ? (
            <p className="mt-2 text-sm text-navy-600">Nothing recorded yet.</p>
          ) : (
            <ol className="mt-2 flex flex-col gap-2">
              {history.map((h) => (
                <li key={h.id} className="flex gap-3 text-sm">
                  <span className="w-[70px] shrink-0 font-mono text-xs text-navy-600">{formatISTTime(h.createdAt)}</span>
                  <span>
                    <span className="text-navy-900">{h.details ? `${h.action.replace(/_/g, ' ')} · ${h.details}` : h.action.replace(/_/g, ' ')}</span>
                    <span className="block text-xs text-navy-600">{h.actorName}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
    </div>
  )
}
