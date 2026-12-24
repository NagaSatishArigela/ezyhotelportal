import type { UseFormRegister, FieldValues, Path } from 'react-hook-form'
import { Input } from '@/components/ui/input'
import { ID_TYPES, INDIAN } from '@/lib/desk/labels'
import { CheckRow, Field, deskInputClass, nativeSelectClass } from './DeskUi'

interface Props<T extends FieldValues> {
  register: UseFormRegister<T>
  foreign: boolean
  requireId: boolean
}

/** ID type, last 4 digits, nationality and the "seen the original" box (shared by check-in and walk-in). */
export function GuestIdFields<T extends FieldValues>({ register, foreign, requireId }: Props<T>) {
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="ID type">
          <select className={nativeSelectClass} {...register('idType' as Path<T>)}>
            {ID_TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Last 4 digits of ID">
          <Input
            className={deskInputClass}
            inputMode="numeric"
            maxLength={4}
            autoComplete="off"
            placeholder="1234"
            {...register('last4' as Path<T>)}
          />
        </Field>
        <Field label="Nationality">
          <select className={nativeSelectClass} {...register('nationality' as Path<T>)}>
            <option value={INDIAN}>Indian</option>
            <option value="Foreign national">Foreign national</option>
          </select>
        </Field>
        {foreign && (
          <Field label="Country (as on passport)">
            <Input className={deskInputClass} autoComplete="off" placeholder="e.g. Germany" {...register('country' as Path<T>)} />
          </Field>
        )}
      </div>
      {foreign && (
        <p className="rounded-[10px] bg-warning-50 px-3 py-2 text-sm text-warning-800">
          Foreign national: check the passport and visa. Form C must be filed within 24 hours — it will appear in the Guest register.
        </p>
      )}
      {requireId && (
        <CheckRow {...register('seen' as Path<T>)}>I have seen the original ID and it matches the guest</CheckRow>
      )}
      <p className="text-xs text-navy-500">Only the last 4 digits are stored. Never write down a full Aadhaar number.</p>
    </>
  )
}

/** The value sent as `nationality`: "Indian", the passport country, or "Foreign national". */
export function nationalityValue(nationality: string, country?: string): string {
  if (nationality === INDIAN) return INDIAN
  return country?.trim() || 'Foreign national'
}
