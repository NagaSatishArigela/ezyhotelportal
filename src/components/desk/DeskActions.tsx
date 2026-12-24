import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useActiveProperty } from '@/hooks/useActiveProperty'
import { useNow } from '@/hooks/useNow'
import { deskApi, deskKeys, type DeskBooking } from '@/lib/api/desk'
import { apiErrorCode, apiErrorMessage } from '@/lib/api-error'
import { formatDuration, formatISTTimeSmart } from '@/lib/ist'
import { needsEarlyCheckoutConfirm, nextAction, timeLeftMs } from '@/lib/desk/status'
import type { InHouseRoom } from '@/lib/desk/validation'
import { CheckInModal } from './CheckInModal'
import { DeskDialog } from './DeskUi'
import { ExtendModal } from './ExtendModal'
import { FormCModal, type FormCTarget } from './FormCModal'
import { NoteModal } from './NoteModal'
import { ReasonModal, type ReasonAct } from './ReasonModal'
import { ScanModal } from './ScanModal'
import { WalkInDialog } from './WalkInDialog'

type Modal =
  | { kind: 'scan' }
  | { kind: 'walkin' }
  | { kind: 'checkin'; booking: DeskBooking; qrCode?: string }
  | { kind: 'early'; booking: DeskBooking }
  | { kind: 'reason'; act: ReasonAct; booking: DeskBooking }
  | { kind: 'note'; booking: DeskBooking }
  | { kind: 'formc'; target: FormCTarget }
  | { kind: 'extend'; booking: DeskBooking }

export interface DeskActionsApi {
  openScan: () => void
  openWalkIn: () => void
  startCheckIn: (b: DeskBooking, qrCode?: string) => void
  checkOut: (b: DeskBooking) => void
  markNoShow: (b: DeskBooking) => void
  reinstate: (b: DeskBooking) => void
  cancelRefund: (b: DeskBooking) => void
  addNote: (b: DeskBooking) => void
  recordFormC: (t: FormCTarget) => void
  extendStay: (b: DeskBooking) => void
  /** Run the booking's next action (Check in / Check out / Reinstate / Call guest). */
  runNext: (b: DeskBooking) => void
  checkingOutId: string | null
}

const Ctx = createContext<DeskActionsApi | null>(null)

export function useDeskActions(): DeskActionsApi {
  const v = useContext(Ctx)
  if (!v) throw new Error('useDeskActions must be used inside <DeskActionsProvider>')
  return v
}

/** Rooms in use now, from the desk's today view (used to stop double-giving a room number). */
export function useInHouseRooms(propertyId: string | null): InHouseRoom[] {
  const { data } = useQuery({
    queryKey: deskKeys.today(propertyId),
    queryFn: () => deskApi.today(propertyId as string),
    enabled: !!propertyId,
    refetchInterval: 60_000,
  })
  return useMemo(
    () => (data?.inHouse ?? []).filter((b) => !!b.roomNumber).map((b) => ({ roomNumber: b.roomNumber as string, guestName: b.guestName })),
    [data],
  )
}

export function DeskActionsProvider({ children }: { children: React.ReactNode }) {
  const { propertyId, isLive } = useActiveProperty()
  const qc = useQueryClient()
  const now = useNow()
  const [modal, setModal] = useState<Modal | null>(null)
  const [earlyError, setEarlyError] = useState<string | null>(null)
  const inHouse = useInHouseRooms(isLive ? propertyId : null)
  const { data: today } = useQuery({
    queryKey: deskKeys.today(propertyId),
    queryFn: () => deskApi.today(propertyId as string),
    enabled: !!propertyId && isLive,
    refetchInterval: 60_000,
  })
  const sampleRoomTypeId = today?.freeNow[0]?.roomTypeId

  const close = useCallback(() => { setModal(null); setEarlyError(null) }, [])

  const checkOutM = useMutation({
    mutationFn: ({ b, early }: { b: DeskBooking; early: boolean }) => deskApi.checkOut(propertyId as string, b.id, early),
    onSuccess: (_r, { b }) => {
      qc.invalidateQueries({ queryKey: deskKeys.all(propertyId) })
      toast.success(`${b.guestName ?? 'Guest'} checked out${b.roomNumber ? ` of room ${b.roomNumber}` : ''}`)
      close()
    },
    onError: (err, { b, early }) => {
      if (!early && apiErrorCode(err) === 'early_checkout') {
        setModal({ kind: 'early', booking: b })
        return
      }
      const msg = apiErrorMessage(err, 'Could not check the guest out. Please try again.')
      if (early) setEarlyError(msg)
      else toast.error(msg)
    },
  })

  const api = useMemo<DeskActionsApi>(() => {
    const checkOut = (b: DeskBooking) => {
      if (needsEarlyCheckoutConfirm(b, Date.now())) setModal({ kind: 'early', booking: b })
      else checkOutM.mutate({ b, early: false })
    }
    const startCheckIn = (b: DeskBooking, qrCode?: string) => setModal({ kind: 'checkin', booking: b, qrCode })
    const reinstate = (b: DeskBooking) => setModal({ kind: 'reason', act: 'reinstate', booking: b })
    return {
      openScan: () => setModal({ kind: 'scan' }),
      openWalkIn: () => setModal({ kind: 'walkin' }),
      startCheckIn,
      checkOut,
      markNoShow: (b) => setModal({ kind: 'reason', act: 'noshow', booking: b }),
      reinstate,
      cancelRefund: (b) => setModal({ kind: 'reason', act: 'cancel', booking: b }),
      addNote: (b) => setModal({ kind: 'note', booking: b }),
      recordFormC: (t) => setModal({ kind: 'formc', target: t }),
      extendStay: (b) => setModal({ kind: 'extend', booking: b }),
      runNext: (b) => {
        const a = nextAction(b, Date.now())
        if (!a) return
        if (a.kind === 'checkin') startCheckIn(b)
        else if (a.kind === 'checkout') checkOut(b)
        else if (a.kind === 'reinstate') reinstate(b)
        else if (a.kind === 'call') toast(`Call ${b.guestName ?? 'the guest'} on ${b.guestPhone ? `+91 ${b.guestPhone}` : 'the number in the booking'}`)
      },
      checkingOutId: checkOutM.isPending ? checkOutM.variables?.b.id ?? null : null,
    }
  }, [checkOutM])

  const onOpenChange = (open: boolean) => { if (!open) close() }

  return (
    <Ctx.Provider value={api}>
      {children}
      {propertyId && (
        <>
          <ScanModal
            open={modal?.kind === 'scan'}
            onOpenChange={onOpenChange}
            propertyId={propertyId}
            now={now}
            onFound={(b, qr) => setModal({ kind: 'checkin', booking: b, qrCode: qr })}
          />
          <WalkInDialog
            open={modal?.kind === 'walkin'}
            onOpenChange={onOpenChange}
            propertyId={propertyId}
            inHouse={inHouse}
            sampleRoomTypeId={sampleRoomTypeId}
          />
          {modal?.kind === 'checkin' && (
            <CheckInModal open onOpenChange={onOpenChange} propertyId={propertyId} booking={modal.booking} qrCode={modal.qrCode} inHouse={inHouse} />
          )}
          {modal?.kind === 'reason' && (
            <ReasonModal open onOpenChange={onOpenChange} propertyId={propertyId} booking={modal.booking} act={modal.act} />
          )}
          {modal?.kind === 'note' && <NoteModal open onOpenChange={onOpenChange} propertyId={propertyId} booking={modal.booking} />}
          {modal?.kind === 'formc' && <FormCModal open onOpenChange={onOpenChange} propertyId={propertyId} target={modal.target} />}
          {modal?.kind === 'extend' && <ExtendModal open onOpenChange={onOpenChange} propertyId={propertyId} booking={modal.booking} />}
          {modal?.kind === 'early' && (
            <DeskDialog
              open
              onOpenChange={onOpenChange}
              title="Check out early?"
              description={`${modal.booking.guestName ?? 'The guest'} is booked until ${formatISTTimeSmart(modal.booking.checkOutAt)} (${formatDuration(
                timeLeftMs(modal.booking, now),
              )} left). No refund is given for unused hours.`}
              error={earlyError}
              confirmLabel="Check out now"
              confirmTone="dark"
              busy={checkOutM.isPending}
              onConfirm={() => { setEarlyError(null); checkOutM.mutate({ b: modal.booking, early: true }) }}
            />
          )}
        </>
      )}
    </Ctx.Provider>
  )
}
