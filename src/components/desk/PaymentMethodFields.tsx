import { Input } from '@/components/ui/input'
import type { DeskPaymentMethod } from '@/lib/api/desk'
import { PAYMENT_METHODS } from '@/lib/desk/labels'
import { cn } from '@/lib/utils'
import { Field, deskInputClass } from './DeskUi'

interface Props {
  method: DeskPaymentMethod
  onMethod: (m: DeskPaymentMethod) => void
  reference: string
  onReference: (v: string) => void
}

/** Cash, the hotel's own UPI or the hotel's card machine. The money stays with the hotel. */
export function PaymentMethodFields({ method, onMethod, reference, onReference }: Props) {
  return (
    <div className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-[13px] font-semibold text-navy-700">Payment taken at the desk</legend>
        <div role="radiogroup" className="flex flex-wrap gap-2">
          {PAYMENT_METHODS.map((p) => (
            <label
              key={p.value}
              className={cn(
                'flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-600 has-[:focus-visible]:ring-offset-2',
                method === p.value ? 'border-navy-900 bg-navy-900 text-white' : 'border-navy-200 bg-white text-navy-700',
              )}
            >
              <input
                type="radio"
                name="desk-payment-method"
                value={p.value}
                checked={method === p.value}
                onChange={() => onMethod(p.value)}
                className="sr-only"
              />
              {p.label}
            </label>
          ))}
        </div>
      </fieldset>
      {method !== 'cash' && (
        <Field label={method === 'hotel_upi' ? 'UPI reference (optional)' : 'Card slip number (optional)'}>
          <Input className={deskInputClass} autoComplete="off" maxLength={80} value={reference} onChange={(e) => onReference(e.target.value)} />
        </Field>
      )}
    </div>
  )
}
