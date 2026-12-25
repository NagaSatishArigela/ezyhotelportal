import { createContext, useContext, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { deskApi, deskKeys, type DeskBooking } from '@/lib/api/desk'
import type { InHouseRoom } from '@/lib/desk/validation'
import type { FormCTarget } from './FormCModal'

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
  /** Take the amount due (amountDuePaise) at the desk. */
  collect: (b: DeskBooking) => void
  /** Run the booking's next action (Check in / Check out / Reinstate / Call guest). */
  runNext: (b: DeskBooking) => void
  checkingOutId: string | null
}

export const DeskActionsContext = createContext<DeskActionsApi | null>(null)

export function useDeskActions(): DeskActionsApi {
  const v = useContext(DeskActionsContext)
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
