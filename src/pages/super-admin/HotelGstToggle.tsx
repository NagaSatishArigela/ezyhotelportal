import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { superAdminApi } from '@/lib/api/superAdminApi'
import { apiErrorMessage } from '@/lib/api-error'

/**
 * Super admin: is the hotel registered for GST? Registered: the hotel pays
 * the GST on its app bookings and EzyHotels collects TCS. Not registered:
 * EzyHotels pays the GST (section 9(5)). New bookings only; asks once.
 */
export function HotelGstToggle({ hotel }: { hotel: { id: string; name: string; gstRegistered?: boolean } }) {
  const qc = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const registered = !!hotel.gstRegistered
  const save = useMutation({
    mutationFn: () => superAdminApi.setHotelGst(hotel.id, !registered),
    onSuccess: (r) => {
      toast.success(r.gstRegistered ? `${hotel.name} is marked as GST-registered` : `${hotel.name} is marked as not registered; EzyHotels pays its GST`)
      setConfirming(false)
      void qc.invalidateQueries({ queryKey: ['platform-directory'] })
    },
    onError: (e) => {
      setConfirming(false)
      toast.error(apiErrorMessage(e, 'Could not save. Please try again.'))
    },
  })
  return (
    <div className="flex flex-col items-start gap-1" data-testid={`gst-status-${hotel.id}`}>
      <span>{registered ? 'Registered' : 'Not registered (EzyHotels pays)'}</span>
      {confirming ? (
        <span className="flex gap-1">
          <Button size="sm" onClick={() => save.mutate()} loading={save.isPending} data-testid={`gst-confirm-${hotel.id}`}>
            {registered ? 'Yes, not registered' : 'Yes, registered'}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setConfirming(false)}>Cancel</Button>
        </span>
      ) : (
        <Button
          size="sm"
          variant="outline"
          onClick={() => setConfirming(true)}
          aria-label={registered ? `Mark ${hotel.name} as not registered for GST` : `Mark ${hotel.name} as registered for GST`}
          data-testid={`gst-toggle-${hotel.id}`}
        >
          {registered ? 'Mark not registered' : 'Mark registered'}
        </Button>
      )}
    </div>
  )
}
