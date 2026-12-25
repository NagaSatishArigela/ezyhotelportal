import { requiredBookingPolicy } from '@/lib/property-details'
import { normalizePropertyType, dormitorySchema, PROPERTY_TYPES } from '@/lib/accommodation'
import { DormitorySummary, OtherAccommodationSummary } from '@/components/shared/AccommodationSummary'
import { DormitoryFields, OtherAccommodationFields } from './AccommodationFields'
import { SavedCompliance } from '@/components/owner/SavedCompliance'
import { AmenityPicker } from '@/components/owner/AmenityPicker'
import { PropertyDetailsFields } from '@/components/owner/PropertyDetailsFields'
import { PropertyDetailsSummary } from '@/components/owner/PropertyDetailsSummary'
import { documentRequirements, type DocumentType } from '@/lib/document-requirements'
import { submitApplication } from '@/lib/onboarding-session'
import { saveApplicationProgress } from '@/lib/save-application'
import { useEffect, useState, useCallback, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { step1Schema, step2Schema, roomSchema, photosGateSchema, step4Schema, docsGateSchema, step6Schema, completedOnboardingSteps, type Step1Data, type Step2Data, type HouseRulesData, type Step4Data, type RoomData, type Step6Data } from '@/lib/onboarding-validation'
import { toast } from 'sonner'
import {
  Building2, Camera, CheckCircle, CreditCard, FileText, Home,
  IndianRupee, MapPin, Shield, Upload, Waves,
  Trash2, Plus, Search, Loader2,
  ChevronDown, Star, X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { FieldWrapper } from '@/components/shared/FieldWrapper'
import { DocumentUploader } from '@/components/shared/DocumentUploader'
import { FilePreview } from '@/components/shared/FilePreview'
import { PHOTO_ACCEPT, validateUpload } from '@/lib/upload-validation'
import { uploadErrorMessage } from '@/lib/upload-error'
import { UploadedPhoto } from '@/components/shared/UploadedPhoto'
import { cn, formatINR } from '@/lib/utils'
import { useOnboardingStore } from '@/store/onboarding.store'
import { useAutoSave, useAutoSaveSnapshot } from '@/hooks/useAutoSave'
import {
  saveOnboardingStep,
  verifyIFSC, uploadFile, verifyPincode,
} from '@/lib/portal-api'
import { completeServerSteps } from '@/lib/onboarding-mapping'
import { CappedPricePreview } from '@/components/owner/CappedPricePreview'
import {
  DEFAULT_RATE_RULES, FIXED_ROOM_TYPE_LABELS, MIN_STAY_OPTIONS, ROOM_TYPE_ORDER,
  checkRoomRates, minFulldayFor, normaliseMinStay, type FixedRoomType,
} from '@/lib/pricing-rules'
import { useNavigate } from '@tanstack/react-router'

// ── Real auto-save hook ─────────────────────────────────────────────────────
// Creates the property draft on first save, then saves each step to the backend.
// Also registers saveNow with the store so WizardShell can flush any pending
// debounce before navigating away (avoids losing data on fast "Continue" clicks).

// `step` is the PORTAL UX step (1–7). saveFn maps the accumulated stepData to
// the SERVER contract's 5 steps and PATCHes only the server step(s) this screen
// feeds — so every request carries whitelisted server fields and stops 400ing.
// `validate` (optional) runs the screen's existing zod/RHF check before the
// pending save is flushed; a rejection here blocks navigation in WizardShell.
// Last successfully-saved payload signature per `${draftId}:${serverStep}` —
// lets autosave skip re-PATCHing unchanged steps and avoid rate-limit 429s.

function useOnboardingAutoSave(step: number, validate?: () => Promise<boolean>) {
  const setOnBeforeNext = useOnboardingStore((s) => s.setOnBeforeNext)

  const result = useAutoSave({
    step,
    saveFn: () => saveApplicationProgress(step),
    onError: (error) => toast.error(describeProgressSaveError(error)),
  })

  // Keep stable refs so the effect dependency doesn't change on every render
  const saveNowRef = useRef(result.saveNow)
  saveNowRef.current = result.saveNow
  const validateRef = useRef(validate)
  validateRef.current = validate

  useEffect(() => {
    setOnBeforeNext(async () => {
      if (validateRef.current) {
        const ok = await validateRef.current()
        if (!ok) {
          throw Object.assign(
            new Error('Please fix the highlighted fields before continuing.'),
            { isValidation: true },
          )
        }
      }
      try {
        await saveNowRef.current()
      } catch (error) {
        throw Object.assign(new Error(describeProgressSaveError(error)), { isValidation: true })
      }
    })
    return () => setOnBeforeNext(null)
  }, [setOnBeforeNext])

  return result
}

// ── Shared helpers ─────────────────────────────────────────────────────────

const PLATFORM_COMMISSION = 12 // default %; editable by Admin in Super Admin settings

const COMMISSION_BY_CATEGORY: Record<string, number> = {
  budget: 12,
  mid: 10,
  premium: 8,
}

function StepHeader({ step, title, subtitle }: { step: number; title: string; subtitle: string }) {
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-wider text-primary-600">Step {step} of 7</p>
      <h1 className="mt-1 font-display text-2xl font-bold text-navy-900">{title}</h1>
      <p className="mt-1 max-w-2xl text-sm text-navy-500">{subtitle}</p>
    </div>
  )
}

function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-(--radius-lg) border border-border bg-white p-6 shadow-1', className)}>
      {children}
    </div>
  )
}

function SideNote({ icon: Icon, title, body, variant = 'info' }: {
  icon: React.ElementType; title: string; body: string; variant?: 'info' | 'warning' | 'success'
}) {
  const colours = {
    info:    { bg: 'bg-primary-50 border-primary-100', text: 'text-primary-600' },
    warning: { bg: 'bg-warning-50 border-warning-400', text: 'text-warning-600' },
    success: { bg: 'bg-success-50 border-success-500', text: 'text-success-700' },
  }[variant]
  return (
    <div className={cn('rounded-(--radius-lg) border p-4', colours.bg)}>
      <Icon className={colours.text} size={20} aria-hidden />
      <p className="mt-3 text-sm font-bold text-navy-900">{title}</p>
      <p className="mt-1 text-sm text-navy-600">{body}</p>
    </div>
  )
}

function TwoCol({ children, side }: { children: React.ReactNode; side: React.ReactNode }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_260px]">
      <Card>{children}</Card>
      <div className="space-y-4">{side}</div>
    </div>
  )
}

// ── Step 1 — Account & owner identity ──────────────────────────────────────


const CATEGORIES = [
  { value: 'budget',  label: 'Budget',      desc: 'Economy lodging, no frills', commission: 12 },
  { value: 'mid',     label: 'Mid-market',  desc: 'Comfort + standard amenities', commission: 10 },
  { value: 'premium', label: 'Premium',     desc: 'Upscale experience, full service', commission: 8 },
]

export function Step1PropertyDetails() {
  const stored = useOnboardingStore((s) => s.stepData[1] as Partial<Step1Data> | undefined)
  const { register, watch, setValue, trigger, formState: { errors } } = useForm<Step1Data>({
    resolver: zodResolver(step1Schema),
    defaultValues: {
      ownerName: stored?.ownerName ?? '',
      phone: stored?.phone ?? '',
      email: stored?.email ?? '',
      businessEntity: stored?.businessEntity ?? 'individual',
      businessName: stored?.businessName ?? '',
      gstNumber: stored?.gstNumber ?? '',
      propertyCategory: stored?.propertyCategory ?? 'mid',
    },
  })

  const values = watch()
  const { triggerSave } = useOnboardingAutoSave(1, () => trigger())

  useAutoSaveSnapshot(values as Record<string, unknown>, triggerSave)

  const category = watch('propertyCategory')

  return (
    <div className="space-y-6">
      <StepHeader step={1} title="Account & owner identity" subtitle="Tell us who will manage payouts and be legally responsible for this listing." />
      <TwoCol side={<SideNote icon={Shield} title="Why we need this" body="We verify every property before it goes live. Most checks finish within 24 hours." />}>
        <div className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <FieldWrapper label="Owner full name" required error={errors.ownerName?.message}>
              <Input {...register('ownerName')} placeholder="As on government ID" error={!!errors.ownerName} />
            </FieldWrapper>
            <FieldWrapper label="Mobile number" required error={errors.phone?.message}>
              <Input {...register('phone')} placeholder="10-digit number" error={!!errors.phone} />
            </FieldWrapper>
            <FieldWrapper label="Email address" required error={errors.email?.message}>
              <Input {...register('email')} type="email" placeholder="yourname@business.com" error={!!errors.email} />
            </FieldWrapper>
            <FieldWrapper label="Business entity" required>
              <Select {...register('businessEntity')}>
                <option value="individual">Individual</option>
                <option value="sole_proprietor">Sole Proprietor</option>
                <option value="partnership">Partnership firm</option>
                <option value="llp">LLP</option>
                <option value="private_limited">Private Limited Company</option>
                <option value="public_limited">Public Limited Company</option>
              </Select>
            </FieldWrapper>
            <FieldWrapper label="Legal / business name" required className="sm:col-span-2" error={errors.businessName?.message}>
              <Input {...register('businessName')} placeholder="Exact name as per GST / PAN" error={!!errors.businessName} />
            </FieldWrapper>
            <FieldWrapper label="GST number" hint="Optional — required to receive GST invoices for commission" error={errors.gstNumber?.message} className="sm:col-span-2">
              <Input {...register('gstNumber')} placeholder="22AAAAA0000A1Z5" error={!!errors.gstNumber} className="font-mono" />
            </FieldWrapper>
          </div>

          <div>
            <p className="text-sm font-semibold text-navy-700 mb-3">Property category <span className="text-error-500">*</span></p>
            <p className="text-xs text-navy-500 mb-3">Determines the platform commission rate and guest expectations.</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setValue('propertyCategory', cat.value as Step1Data['propertyCategory'])}
                  className={cn(
                    'rounded-[12px] border-2 p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
                    category === cat.value
                      ? 'border-primary-600 bg-primary-50'
                      : 'border-border hover:border-navy-200'
                  )}
                >
                  <p className="font-bold text-navy-900">{cat.label}</p>
                  <p className="text-xs text-navy-500 mt-0.5">{cat.desc}</p>
                  <p className="text-xs font-bold text-primary-600 mt-2">{cat.commission}% commission</p>
                </button>
              ))}
            </div>
            <p className="text-xs text-navy-400 mt-2">Default rate. Can be customised by EzyHotels admin.</p>
          </div>

        </div>
      </TwoCol>
    </div>
  )
}

// ── Step 2 — Property details + amenities + policy ──────────────────────────

const PROPERTY_TYPE_ICONS: Record<string, React.ElementType> = {
  hotel: Building2,
  resort: Waves,
  villa: Building2,
  guest_house: Home,
  farm: Home,
  homestay: Home,
  pg: Home,
  lodge: Building2,
  dormitory: Home,
  banquet: Building2,
  other: Building2,
}

export function Step2RoomsPricing() {
  const stored = useOnboardingStore((s) => s.stepData[2] as Partial<Step2Data> | undefined)
  const { register, watch, setValue, trigger, formState: { errors } } = useForm<Step2Data>({
    resolver: zodResolver(step2Schema),
    defaultValues: {
      propertyName: stored?.propertyName ?? '',
      receptionMobile: stored?.receptionMobile ?? '',
      receptionLandline: stored?.receptionLandline ?? '',
      propertyType: normalizePropertyType(stored?.propertyType) ?? 'hotel',
      otherAccommodation: stored?.otherAccommodation,
      detailsByType: stored?.detailsByType ?? {},
      address: stored?.address ?? '',
      addressLine2: stored?.addressLine2 ?? '',
      latitude: stored?.latitude ?? 20.5937,
      longitude: stored?.longitude ?? 78.9629,
      city: stored?.city ?? '',
      state: stored?.state ?? '',
      pincode: stored?.pincode ?? '',
      description: stored?.description ?? '',
      amenities: stored?.amenities ?? [],
      bookingPolicy: stored?.bookingPolicy ?? 'both',
      // Each hotel picks 1, 2 or 3 hours (Naga, Dec 25). Legacy 4–6 h drafts show as 3 h.
      minBookingHours: normaliseMinStay(stored?.minBookingHours),
      defaultCheckinTime: stored?.defaultCheckinTime ?? '12:00',
      defaultCheckoutTime: stored?.defaultCheckoutTime ?? '12:00',
    },
  })

  const values = watch()
  const { triggerSave } = useOnboardingAutoSave(2, () => trigger())
  useAutoSaveSnapshot(values as Record<string, unknown>, triggerSave)

  const [pincodeLoading, setPincodeLoading] = useState(false)
  const amenities = watch('amenities')
  const propertyType = watch('propertyType')
  const bookingPolicy = watch('bookingPolicy')
  const detailsByType = watch('detailsByType') ?? {}
  const fixedBookingPolicy = requiredBookingPolicy(propertyType)
  useEffect(() => {
    if (fixedBookingPolicy && bookingPolicy !== fixedBookingPolicy) setValue('bookingPolicy', fixedBookingPolicy, { shouldDirty: true, shouldValidate: true })
  }, [fixedBookingPolicy, bookingPolicy, setValue])

  const fetchPincode = useCallback(async (pin: string) => {
    if (pin.length !== 6) return
    setPincodeLoading(true)
    try {
      const res = await verifyPincode(pin)
      if (res.city) { setValue('city', res.city); setValue('state', res.state) }
    } catch { /* ignore */ }
    finally { setPincodeLoading(false) }
  }, [setValue])

  const BOOKING_POLICIES = [
    { value: 'hourly',  label: 'Hourly only',           desc: 'Guests book by the hour (minimum 1, 2 or 3 h)' },
    { value: 'fullday', label: 'Full-day only (24h)',    desc: 'Guests book for a full day or overnight' },
    { value: 'both',    label: 'Both hourly & full-day', desc: 'Maximum revenue — offer all options' },
  ]

  return (
    <div className="space-y-6">
      <StepHeader step={2} title="Property details" subtitle="This appears on your public listing and helps guests find and trust your property." />

      <TwoCol side={
        <SideNote icon={MapPin} title="Location accuracy" body="Guests use this for navigation. Enter the full address so the map pin lands at the entrance." variant="warning" />
      }>
        <div className="space-y-5">
          {/* Property name + type */}
          <FieldWrapper label="Property name" required error={errors.propertyName?.message}>
            <Input {...register('propertyName')} placeholder="e.g. The Park Suites" error={!!errors.propertyName} />
          </FieldWrapper>

          <div>
            <p className="text-sm font-semibold text-navy-700 mb-2">Property type <span className="text-error-500">*</span></p>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {PROPERTY_TYPES.map(({ value, label }) => {
                const Icon = PROPERTY_TYPE_ICONS[value]
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={propertyType === value}
                    onClick={() => {
                      setValue('propertyType', value)
                      if (value === 'other' && !watch('otherAccommodation')) setValue('otherAccommodation', {})
                    }}
                    className={cn(
                      'rounded-[10px] border p-3 text-xs font-semibold text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
                      propertyType === value ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-border text-navy-600 hover:border-navy-300'
                    )}
                  >
                    <Icon className="mx-auto mb-1" size={16} aria-hidden />{label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FieldWrapper label="Office Reception mobile number" required error={errors.receptionMobile?.message} hint="For all property notifications and status updates">
              <Input {...register('receptionMobile')} type="tel" inputMode="tel" autoComplete="tel-national" aria-label="Office Reception mobile number" aria-required="true" placeholder="10-digit mobile number" error={!!errors.receptionMobile} />
            </FieldWrapper>
            <FieldWrapper label="Reception landline number" error={errors.receptionLandline?.message} hint="Optional — include the STD code">
              <Input {...register('receptionLandline')} type="tel" inputMode="tel" aria-label="Reception landline number" placeholder="e.g. 080 23456789" error={!!errors.receptionLandline} />
            </FieldWrapper>
          </div>

          {/* Address */}
          <FieldWrapper label="Street address (line 1)" required error={errors.address?.message}>
            <Input {...register('address')} placeholder="Building, street, locality" error={!!errors.address} />
          </FieldWrapper>
          <FieldWrapper label="Address line 2" required error={errors.addressLine2?.message} hint="Area, sub-locality, or additional directions">
            <Input {...register('addressLine2')} placeholder="Landmark area, sector, or nearby directions" error={!!errors.addressLine2} />
          </FieldWrapper>
          <div className="grid gap-3 sm:grid-cols-3">
            <FieldWrapper label="PIN code" required error={errors.pincode?.message}>
              <div className="relative">
                <Input
                  {...register('pincode', { onBlur: (e) => fetchPincode(e.target.value) })}
                  aria-label="PIN code"
                  placeholder="6 digits"
                  maxLength={6}
                  inputMode="numeric"
                  error={!!errors.pincode}
                />
                {pincodeLoading && <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-navy-400" />}
              </div>
            </FieldWrapper>
            <FieldWrapper label="City" required error={errors.city?.message}>
              <Input {...register('city')} placeholder="Auto-filled" error={!!errors.city} />
            </FieldWrapper>
            <FieldWrapper label="State" required error={errors.state?.message}>
              <Input {...register('state')} placeholder="Auto-filled" error={!!errors.state} />
            </FieldWrapper>
          </div>

          {/* Map location — pin coordinates */}
          <div className="rounded-[12px] border border-border bg-navy-50 p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <MapPin size={16} className="text-primary-600" />
                <p className="text-sm font-semibold text-navy-800">Map location</p>
              </div>
              <button
                type="button"
                onClick={() => { setValue('latitude', 20.5937); setValue('longitude', 78.9629) }}
                className="text-xs font-semibold text-primary-600 hover:underline"
              >
                Reset pin to India
              </button>
            </div>
            <p className="text-xs text-navy-500 mb-3">
              Drop the pin at your property entrance. Enter the exact coordinates below —
              guests use these for navigation.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <FieldWrapper label="Latitude" required error={errors.latitude?.message}>
                <Input
                  {...register('latitude', { valueAsNumber: true })}
                  type="number"
                  step="any"
                  placeholder="20.5937"
                  className="font-mono"
                  error={!!errors.latitude}
                />
              </FieldWrapper>
              <FieldWrapper label="Longitude" required error={errors.longitude?.message}>
                <Input
                  {...register('longitude', { valueAsNumber: true })}
                  type="number"
                  step="any"
                  placeholder="78.9629"
                  className="font-mono"
                  error={!!errors.longitude}
                />
              </FieldWrapper>
            </div>
          </div>

          <FieldWrapper label="Description" error={errors.description?.message} hint="Describe the location, vibe, and what makes guests choose you.">
            <Textarea {...register('description')} rows={3} placeholder="A centrally located boutique stay ideal for business travellers and short city breaks..." />
          </FieldWrapper>
        </div>
      </TwoCol>

      {propertyType === 'other' && (
        <Card>
          {watch('otherAccommodation') ? <OtherAccommodationFields value={watch('otherAccommodation')} onChange={(value) => setValue('otherAccommodation', value, { shouldValidate: true })} />
            : <Button type="button" variant="outline" onClick={() => setValue('otherAccommodation', {})}>Add accommodation facilities</Button>}
          {errors.otherAccommodation && <p role="alert" className="mt-3 text-xs text-error-500">{errors.otherAccommodation.message}</p>}
        </Card>
      )}

      {/* Amenities */}
      <PropertyDetailsFields placement="before" propertyType={propertyType} value={detailsByType[propertyType] ?? {}}
        onChange={next => setValue('detailsByType', { ...detailsByType, [propertyType]: next }, { shouldDirty: true, shouldValidate: true })} />
      <Card>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-display font-bold text-navy-900">Amenities</h2>
            <p className="text-xs text-navy-500 mt-0.5">Select all that apply — guests filter by these</p>
          </div>
          <Badge variant={amenities.length >= 3 ? 'green' : 'amber'}>
            {amenities.length} selected {amenities.length < 3 ? '(min 3)' : '✓'}
          </Badge>
        </div>
        {errors.amenities && <p className="text-xs text-error-500 mb-3">{errors.amenities.message}</p>}
        <AmenityPicker propertyType={propertyType} value={amenities}
          onChange={next => setValue('amenities', next, { shouldDirty: true, shouldValidate: true })} />
      </Card>

      {/* Booking policy */}
      <PropertyDetailsFields placement="after" propertyType={propertyType} value={detailsByType[propertyType] ?? {}}
        onChange={next => setValue('detailsByType', { ...detailsByType, [propertyType]: next }, { shouldDirty: true, shouldValidate: true })} />
      <Card>
        <h2 className="font-display font-bold text-navy-900 mb-1">Booking policy</h2>
        <p className="text-xs text-navy-500 mb-4">This controls what pricing options guests see. You can change this later.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {BOOKING_POLICIES.filter(policy => !fixedBookingPolicy || policy.value === fixedBookingPolicy).map(({ value, label, desc }) => (
            <button
              key={value}
              type="button"
              onClick={() => setValue('bookingPolicy', value as Step2Data['bookingPolicy'])}
              className={cn(
                'rounded-[12px] border-2 p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
                bookingPolicy === value ? 'border-primary-600 bg-primary-50' : 'border-border hover:border-navy-200'
              )}
            >
              <p className="font-bold text-navy-900 text-sm">{label}</p>
              <p className="text-xs text-navy-500 mt-1">{desc}</p>
            </button>
          ))}
        </div>
        {bookingPolicy !== 'fullday' && (
          <div className="mt-4">
            <FieldWrapper label="Minimum stay" hint="Shortest stay guests can book. Guests then pay by the hour, never more than your full-day price.">
              <Select {...register('minBookingHours', { valueAsNumber: true })} className="w-48" aria-label="Minimum stay">
                {MIN_STAY_OPTIONS.map((h) => <option key={h} value={h}>{h} hour{h > 1 ? 's' : ''}</option>)}
              </Select>
            </FieldWrapper>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2 mt-4">
          <FieldWrapper label="Default check-in time">
            <Input {...register('defaultCheckinTime')} type="time" className="w-40" />
          </FieldWrapper>
          <FieldWrapper label="Default check-out time">
            <Input {...register('defaultCheckoutTime')} type="time" className="w-40" />
          </FieldWrapper>
        </div>
      </Card>
    </div>
  )
}

// ── Step 3 — Media & gallery ────────────────────────────────────────────────

// Server Photo.category vocabulary (contract §Step 4).
type PhotoCategory = 'exterior' | 'room' | 'reception' | 'washroom' | 'common'

interface PhotoEntry {
  id: string
  category: PhotoCategory
  url: string
  isPrimary?: boolean
  sortOrder?: number
}

const PHOTO_CATEGORIES: { id: PhotoCategory; label: string; required: boolean; hint: string }[] = [
  { id: 'exterior',  label: 'Exterior / entrance', required: true,  hint: 'Facade, entrance, signage' },
  { id: 'room',      label: 'Rooms',               required: true,  hint: 'Guest rooms / suites' },
  { id: 'reception', label: 'Reception / lobby',   required: false, hint: 'Front desk, waiting area' },
  { id: 'washroom',  label: 'Washroom',            required: false, hint: 'Bathrooms' },
  { id: 'common',    label: 'Common areas',        required: false, hint: 'Pool, rooftop, dining, views' },
]

const MAX_PER_CATEGORY = 10
const MAX_TOTAL = 25

// Minimal gate: at least one photo AND one marked as cover before Continue.

export function Step3Policies() {
  const draftId = useOnboardingStore((s) => s.draftId)
  const stored = useOnboardingStore(
    (s) => s.stepData[3] as { reviewerNotes?: string; photos?: PhotoEntry[] } | undefined,
  )
  const [photos, setPhotos] = useState<PhotoEntry[]>(stored?.photos ?? [])
  const [reviewerNotes, setReviewerNotes] = useState(stored?.reviewerNotes ?? '')
  const [busy, setBusy] = useState<PhotoCategory | null>(null)
  const uploadBusy = useRef(false)
  const localPhotos = useRef<Record<string, string>>({})
  const categoryInputs = useRef<Partial<Record<PhotoCategory, HTMLInputElement | null>>>({})
  const replacementInput = useRef<HTMLInputElement>(null)
  const replacement = useRef<PhotoEntry | null>(null)
  useEffect(() => () => { Object.values(localPhotos.current).forEach(URL.revokeObjectURL) }, [])

  const validate = useCallback(async () => {
    if (uploadBusy.current) { toast.error('Wait for the photo upload to finish.'); return false }
    const result = photosGateSchema.safeParse(photos)
    if (!result.success) {
      toast.error(result.error.issues[0]?.message ?? 'Add photos before continuing.')
      return false
    }
    return true
  }, [photos])

  const { triggerSave } = useOnboardingAutoSave(3, validate)

  useAutoSaveSnapshot({ reviewerNotes, photos }, triggerSave)

  const addFiles = async (category: PhotoCategory, files: FileList | null) => {
    if (!files || files.length === 0 || uploadBusy.current) return
    const list = Array.from(files)
    const inCategory = photos.filter((p) => p.category === category).length
    const total = photos.length

    if (total >= MAX_TOTAL) { toast.error(`You can upload at most ${MAX_TOTAL} photos.`); return }
    if (inCategory >= MAX_PER_CATEGORY) { toast.error(`Max ${MAX_PER_CATEGORY} photos per category.`); return }

    const room = Math.min(list.length, MAX_PER_CATEGORY - inCategory, MAX_TOTAL - total)
    const accepted = list.slice(0, room)
    if (accepted.length < list.length) toast.info(`Only ${accepted.length} photo(s) added — category/total limit reached.`)

    uploadBusy.current = true
    setBusy(category)
    let uploadedCount = 0
    try {
      for (const file of accepted) {
        try {
        const issue = validateUpload(file, PHOTO_ACCEPT)
        if (issue) { toast.error(`${file.name}: ${issue}`); continue }
        if (!draftId) throw new Error('Create the property draft before uploading photos')
        const { url } = await uploadFile(file, draftId, 'photo')
        const photoId = crypto.randomUUID()
        localPhotos.current[photoId] = URL.createObjectURL(file)
        uploadedCount++
        setPhotos((prev) => {
          const isFirst = prev.length === 0
          return [
            ...prev,
            {
              id: photoId,
              category,
              url,
              sortOrder: prev.length,
              isPrimary: isFirst, // first-ever photo becomes cover by default
            },
          ]
        })
        } catch (error) {
          toast.error(`${file.name}: ${uploadErrorMessage(error)}`)
        }
      }
      if (uploadedCount) toast.success(`${uploadedCount} photo(s) uploaded`)
    } finally {
      uploadBusy.current = false
      setBusy(null)
    }
  }

  const removePhoto = (id: string) => {
    if (uploadBusy.current) return
    if (localPhotos.current[id]) URL.revokeObjectURL(localPhotos.current[id])
    delete localPhotos.current[id]
    setPhotos((prev) => {
      const next = prev.filter((p) => p.id !== id).map((p, i) => ({ ...p, sortOrder: i }))
      // Ensure a cover still exists if any photos remain.
      if (next.length > 0 && !next.some((p) => p.isPrimary)) next[0].isPrimary = true
      return next
    })
  }

  const setCover = (id: string) => {
    setPhotos((prev) => prev.map((p) => ({ ...p, isPrimary: p.id === id })))
  }

  const replacePhoto = async (file: File) => {
    const photo = replacement.current
    if (!photo || uploadBusy.current) return
    const issue = validateUpload(file, PHOTO_ACCEPT)
    if (issue) { toast.error(issue); return }
    uploadBusy.current = true
    setBusy(photo.category)
    try {
      if (!draftId) throw new Error('Missing property draft')
      const { url } = await uploadFile(file, draftId, 'photo')
      if (localPhotos.current[photo.id]) URL.revokeObjectURL(localPhotos.current[photo.id])
      localPhotos.current[photo.id] = URL.createObjectURL(file)
      setPhotos((prev) => prev.map((entry) => entry.id === photo.id ? { ...entry, url } : entry))
      toast.success('Photo replaced')
    } catch (error) { toast.error(`${uploadErrorMessage(error)} Your previous photo has been kept.`) }
    finally { uploadBusy.current = false; setBusy(null) }
  }

  return (
    <div className="space-y-6">
      <StepHeader step={3} title="Media & gallery" subtitle="High-quality photos increase bookings by 40%. Add at least one photo and mark a cover." />
      <input ref={replacementInput} type="file" accept={PHOTO_ACCEPT} className="sr-only" aria-label="Replacement photo" disabled={busy !== null}
        onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void replacePhoto(file) }} />
      <TwoCol side={
        <SideNote icon={Camera} title="Photo quality rules" body="Use landscape orientation, natural daylight, no watermarks, no text overlays, no misleading crops. Minimum 1200px wide." />
      }>
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-navy-900">Property photos</h2>
            <Badge variant={photos.length > 0 ? 'green' : 'amber'}>{photos.length} / {MAX_TOTAL} added</Badge>
          </div>

          {PHOTO_CATEGORIES.map(({ id, label, required, hint }) => {
            const catPhotos = photos.filter((p) => p.category === id)
            return (
              <div key={id} className="rounded-[12px] border border-border p-4 bg-white">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <p className="text-sm font-semibold text-navy-900">
                      {label}{required && <span className="text-error-500 ml-0.5">*</span>}
                    </p>
                    <p className="text-xs text-navy-500">{hint}</p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Add ${label} photos`}
                    disabled={busy !== null}
                    onClick={() => categoryInputs.current[id]?.click()}
                    className={cn(
                    'inline-flex items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors',
                    busy === id ? 'border-navy-200 text-navy-400 pointer-events-none' : 'border-primary-600 text-primary-700 hover:bg-primary-50',
                  )}>
                    {busy === id ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                    Add
                  </button>
                  <input
                    ref={(input) => { categoryInputs.current[id] = input }}
                    type="file"
                    accept={PHOTO_ACCEPT}
                    disabled={busy !== null}
                    aria-label={`${label} photo files`}
                    multiple
                    className="sr-only"
                    onChange={(e) => { addFiles(id, e.target.files); e.target.value = '' }}
                  />
                </div>

                {catPhotos.length > 0 && (
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,200px),1fr))] gap-3 mt-3">
                    {catPhotos.map((p) => (
                      <div key={p.id} className="relative group min-w-0 overflow-hidden rounded-[8px] border border-border">
                        <div className="relative aspect-[4/3] w-full overflow-hidden bg-navy-50">
                          <UploadedPhoto src={localPhotos.current[p.id] || p.url} alt={label} className="absolute inset-0 w-full h-full object-cover" />
                        </div>
                        {p.isPrimary && (
                          <span className="absolute left-1 top-1 inline-flex items-center gap-1 rounded-[6px] bg-primary-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            <Star size={9} className="fill-white" /> Cover
                          </span>
                        )}
                        <div className="grid grid-cols-2 min-h-20 items-center gap-2 border-t border-border p-2 bg-white">
                          <FilePreview src={localPhotos.current[p.id] || p.url} name={`${label} photo`} />
                          <button type="button" className="text-xs text-primary-700 underline" disabled={busy !== null} aria-label={`Replace ${label} photo`} onClick={() => { replacement.current = p; replacementInput.current?.click() }}>Replace</button>
                          {!p.isPrimary && (
                            <button
                              type="button"
                              onClick={() => setCover(p.id)}
                              className="whitespace-nowrap rounded-[6px] bg-navy-50 px-2 py-1 text-xs font-semibold text-navy-700 hover:bg-white"
                            >
                              Set cover
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => removePhoto(p.id)}
                            className="ml-auto rounded-[6px] bg-error-500/90 p-1 text-white hover:bg-error-500"
                            aria-label="Remove photo"
                            disabled={busy !== null}
                          >
                            <X size={11} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}

          <FieldWrapper label="Photo notes for reviewer" hint="Optional — mention renovations, seasonal views, or anything the photos don't show.">
            <Textarea
              value={reviewerNotes}
              onChange={(e) => setReviewerNotes(e.target.value)}
              rows={2}
              placeholder="E.g. Rooftop pool photo is from April 2026 post-renovation."
            />
          </FieldWrapper>
        </div>
      </TwoCol>
    </div>
  )
}

// ── Step 4 — Rooms & pricing ────────────────────────────────────────────────

const BED_TYPES = ['King', 'Queen', 'Twin', 'Double', 'Bunk', 'Sofa bed']

const ROOM_AMENITIES = [
  'AC', 'Non-AC', 'TV', 'Mini-bar', 'Balcony', 'City view', 'Bathtub',
  'Attached bath', 'Safe', 'Work desk', 'Kitchenette',
]

// Room types are fixed (AC, Non-AC, Suite, Dorm) and unique per property.
const ROOM_TYPE_OPTIONS = ROOM_TYPE_ORDER.map((value) => ({ value, label: FIXED_ROOM_TYPE_LABELS[value] }))




const YNR = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
  { value: 'on_request', label: 'On request' },
]
const YN = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
]
const HOUSE_RULE_FIELDS: {
  key: keyof HouseRulesData
  label: string
  options: { value: string; label: string }[]
}[] = [
  { key: 'couple_friendly',   label: 'Couple friendly',      options: YNR },
  { key: 'pet_friendly',      label: 'Pet friendly',         options: YNR },
  { key: 'party_allowed',     label: 'Parties allowed',      options: YNR },
  { key: 'outside_food',      label: 'Outside food',         options: YNR },
  { key: 'alcohol_allowed',   label: 'Alcohol allowed',      options: [
    { value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }, { value: 'not_allowed', label: 'Not allowed' },
  ] },
  { key: 'smoking_allowed',   label: 'Smoking allowed',      options: [
    { value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }, { value: 'designated_area', label: 'Designated area' },
  ] },
  { key: 'bachelor_groups',   label: 'Bachelor groups',      options: YN },
  { key: 'id_proof_required', label: 'ID proof required',    options: YN },
]

const DEFAULT_HOUSE_RULES: HouseRulesData = {
  couple_friendly:   'yes',
  pet_friendly:      'no',
  party_allowed:     'no',
  outside_food:      'on_request',
  alcohol_allowed:   'no',
  smoking_allowed:   'no',
  bachelor_groups:   'yes',
  id_proof_required: 'yes',
  noiseCutoffTime:   '',
  alcoholPolicyNote: '',
}

const DEFAULT_ROOMS: RoomData[] = [
  { id: 'r1', name: 'Standard room', type: 'ac', count: 8, maxOccupancy: 2, bedType: 'King', sizeNote: '220 sqft', amenities: ['AC', 'TV', 'Attached bath'], hourlyRate: 299, fulldayRate: 2999 },
]

function RoomCard({ room, onUpdate, onDelete, bookingPolicy, dormitoryProperty, minBookingHours }: {
  room: RoomData
  onUpdate: (r: RoomData) => void
  onDelete: () => void
  bookingPolicy: string
  dormitoryProperty: boolean
  minBookingHours: number
}) {
  const [open, setOpen] = useState(false)
  const validation = roomSchema.safeParse(room)
  const typeLabel = (room.type === 'dorm' && room.dormitory?.roomName) || room.name || FIXED_ROOM_TYPE_LABELS[room.type as FixedRoomType]
  const sellsHourly = bookingPolicy === 'hourly' || bookingPolicy === 'both'
  const sellsDay = bookingPolicy === 'fullday' || bookingPolicy === 'both'
  const rates = checkRoomRates(
    { hourly: sellsHourly ? room.hourlyRate : null, fullday: sellsDay ? room.fulldayRate : null },
    DEFAULT_RATE_RULES,
    { requireHourly: sellsHourly, requireFullday: sellsDay },
  )
  const setNum = (v: string) => (v === '' ? undefined : Number(v))
  const toggleAmenity = (a: string) => {
    onUpdate({ ...room, amenities: room.amenities.includes(a) ? room.amenities.filter((x) => x !== a) : [...room.amenities, a] })
  }

  return (
    <div className="rounded-(--radius-lg) border border-border bg-white shadow-1 overflow-hidden">
      <div
        role="button"
        tabIndex={0}
        aria-expanded={open}
        aria-label={`${typeLabel} room details`}
        className="flex items-center justify-between p-5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen((o) => !o) }
        }}
      >
        <div>
          <p className="font-display font-bold text-navy-900">{typeLabel}</p>
          <p className="text-sm text-navy-500 mt-0.5">
            {room.count} rooms · {room.type === 'dorm' ? room.dormitory?.bedType ?? 'Bed type pending' : `${room.bedType} bed`} · Max {room.maxOccupancy} guests
            {room.hourlyRate ? ` · ₹${room.hourlyRate}/hr` : ''}
            {room.fulldayRate ? ` · ₹${room.fulldayRate}/day` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={(e) => { e.stopPropagation(); onDelete() }} className="p-1.5 text-error-400 hover:text-error-600 rounded" aria-label={`Remove ${typeLabel}`}>
            <Trash2 size={14} aria-hidden />
          </button>
          <ChevronDown size={16} className={cn('text-navy-400 transition-transform', open && 'rotate-180')} />
        </div>
      </div>

      {open && (
        <div className="border-t border-border p-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FieldWrapper label="Room name">
              <Input value={room.name} onChange={(e) => onUpdate({ ...room, name: e.target.value })} />
            </FieldWrapper>
            <FieldWrapper label="Room type" required>
              <Select value={room.type} disabled={dormitoryProperty} onChange={(e) => onUpdate({ ...room, type: e.target.value as RoomData['type'], dormitory: e.target.value === 'dorm' ? room.dormitory ?? { linenProvided: [] } : undefined })}>
                {ROOM_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            </FieldWrapper>
            <FieldWrapper label="Total rooms">
              <Input type="number" min={1} value={room.count} onChange={(e) => onUpdate({ ...room, count: Number(e.target.value) })} />
            </FieldWrapper>
            <FieldWrapper label={room.type === 'dorm' ? 'Room capacity (guests allowed)' : 'Max occupancy'}>
              <Input type="number" min={1} max={room.type === 'dorm' ? 500 : 20} value={room.maxOccupancy} onChange={(e) => onUpdate({ ...room, maxOccupancy: Number(e.target.value) })} />
            </FieldWrapper>
            {room.type !== 'dorm' && <FieldWrapper label="Bed type">
              <Select value={room.bedType} onChange={(e) => onUpdate({ ...room, bedType: e.target.value })}>
                {BED_TYPES.map((b) => <option key={b} value={b}>{b}</option>)}
              </Select>
            </FieldWrapper>}
          </div>

          {room.type === 'dorm' && (room.dormitory ? <DormitoryFields value={room.dormitory} onChange={(dormitory) => onUpdate({ ...room, dormitory: { linenProvided: [], ...dormitory } })} />
            : <Button type="button" variant="outline" onClick={() => onUpdate({ ...room, dormitory: { linenProvided: [] } })}>Add dormitory specifications</Button>)}
          {!validation.success && <p role="alert" className="text-xs text-error-500">{room.type === 'dorm' && !dormitorySchema.safeParse(room.dormitory).success ? 'Complete all dormitory specifications. ' : ''}{validation.error.issues.filter((issue) => issue.path[0] !== 'dormitory').map((issue) => issue.message).join(' ')}</p>}

          {/* Pricing: per hour with a cap at the full-day price (Naga, Dec 25) */}
          <div className="grid gap-4 sm:grid-cols-2">
            {sellsHourly && (
              <FieldWrapper label="Hourly rate (₹/hr)" hint="₹100 to ₹5,000 per hour" error={rates.hourly} required>
                <Input
                  type="number" min={DEFAULT_RATE_RULES.hourlyMinRupees} max={DEFAULT_RATE_RULES.hourlyMaxRupees} step={1}
                  value={room.hourlyRate ?? ''} onChange={(e) => onUpdate({ ...room, hourlyRate: setNum(e.target.value) })}
                  prefix="₹" aria-label="Hourly rate (₹/hr)" aria-invalid={!!rates.hourly}
                />
              </FieldWrapper>
            )}

            {sellsDay && (
              <FieldWrapper
                label="Full-day price (₹/24h)"
                hint={sellsHourly && room.hourlyRate ? `At least ${formatINR(minFulldayFor(room.hourlyRate))} (4× the hourly rate)` : 'Price for a 24-hour stay'}
                error={rates.fullday}
                required
              >
                <Input
                  type="number" min={1} step={1}
                  value={room.fulldayRate ?? ''} onChange={(e) => onUpdate({ ...room, fulldayRate: setNum(e.target.value) })}
                  prefix="₹" aria-label="Full-day price (₹/24h)" aria-invalid={!!rates.fullday}
                />
              </FieldWrapper>
            )}
          </div>

          <CappedPricePreview
            hourlyRupees={sellsHourly ? room.hourlyRate ?? null : null}
            fulldayRupees={sellsDay ? room.fulldayRate ?? null : null}
            minBookingHours={minBookingHours}
            valid={rates.valid}
            idPrefix={`onboarding-preview-${room.id}`}
          />

          {/* Room amenities */}
          <div>
            <p className="text-sm font-semibold text-navy-700 mb-2">Room amenities</p>
            <div className="flex flex-wrap gap-2">
              {ROOM_AMENITIES.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => toggleAmenity(a)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                    room.amenities.includes(a) ? 'bg-primary-600 border-primary-600 text-white' : 'border-border text-navy-600 hover:border-navy-400'
                  )}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export function Step4LegalTax() {
  const stored = useOnboardingStore((s) => s.stepData[4] as Partial<Step4Data> | undefined)
  const step2Data = useOnboardingStore((s) => s.stepData[2] as Partial<Step2Data> | undefined)
  const step1Data = useOnboardingStore((s) => s.stepData[1] as Partial<Step1Data> | undefined)
  const bookingPolicy = step2Data?.bookingPolicy ?? 'both'
  const category = step1Data?.propertyCategory ?? 'mid'
  const commission = COMMISSION_BY_CATEGORY[category] ?? PLATFORM_COMMISSION

  const propertyType = step2Data?.propertyType ?? 'hotel'
  const isDormitory = propertyType === 'dormitory'
  const isBanquet = propertyType === 'banquet'

  const [rooms, setRooms] = useState<RoomData[]>((stored?.rooms as RoomData[] ?? DEFAULT_ROOMS).map((room) => isDormitory ? { ...room, type: 'dorm', dormitory: room.dormitory ?? { linenProvided: [] } } : room))
  const [seatingCapacity, setSeatingCapacity] = useState<number | undefined>(
    typeof step2Data?.detailsByType?.banquet?.seatingCapacity === 'number'
      ? step2Data.detailsByType.banquet.seatingCapacity : stored?.seatingCapacity,
  )
  const [houseRules, setHouseRules] = useState<HouseRulesData>(
    (stored as { houseRules?: HouseRulesData } | undefined)?.houseRules ?? DEFAULT_HOUSE_RULES,
  )
  const roomsRef = useRef({ rooms, seatingCapacity, houseRules })
  roomsRef.current = { rooms, seatingCapacity, houseRules }
  const { triggerSave } = useOnboardingAutoSave(4, async () => {
    const base = step4Schema.safeParse(roomsRef.current).success
    // seatingCapacity is server-required only for banquet properties.
    const seatingOk = !isBanquet
      || (typeof roomsRef.current.seatingCapacity === 'number'
        && roomsRef.current.seatingCapacity >= 50
        && roomsRef.current.seatingCapacity <= 5000)
    return base && seatingOk
  })

  useAutoSaveSnapshot({ rooms, seatingCapacity, houseRules }, triggerSave)

  const minStay = normaliseMinStay(step2Data?.minBookingHours)
  // AC, Non-AC and Suite are listed once each; dorm rooms can repeat (a hostel names each one).
  const freeTypes = isDormitory
    ? (['dorm'] as const)
    : ROOM_TYPE_ORDER.filter((t) => t === 'dorm' || !rooms.some((r) => r.type === t))
  const addRoom = () => {
    const type = freeTypes[0]
    if (!type) return
    const newRoom: RoomData = {
      id: `r${Date.now()}`,
      name: FIXED_ROOM_TYPE_LABELS[type],
      type,
      dormitory: type === 'dorm' && isDormitory ? { linenProvided: [] } : undefined,
      count: 4,
      maxOccupancy: 2,
      bedType: 'King',
      sizeNote: '',
      amenities: ['AC', 'TV'],
      hourlyRate: bookingPolicy !== 'fullday' ? 399 : undefined,
      fulldayRate: bookingPolicy !== 'hourly' ? 2999 : undefined,
    }
    setRooms((prev) => [...prev, newRoom])
  }

  const exampleRoom = rooms[0]
  const exampleNet = exampleRoom?.hourlyRate ? Math.round(exampleRoom.hourlyRate * (1 - commission / 100)) : null

  return (
    <div className="space-y-6">
      <StepHeader step={4} title="Rooms & pricing" subtitle="Add each room type once (AC, Non-AC, Suite, Dorm) with an hourly rate and a full-day price. Guests pay by the hour, and never more than the full-day price." />

      {/* Commission transparency */}
      <div className="rounded-(--radius-lg) border border-primary-200 bg-primary-50 p-5 flex flex-col sm:flex-row gap-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-primary-600 text-white">
          <IndianRupee size={18} />
        </div>
        <div className="flex-1">
          <p className="font-display font-bold text-navy-900">Commission — {commission}% platform fee</p>
          <p className="text-sm text-navy-600 mt-1">
            EzyHotels charges <strong>{commission}%</strong> on each completed booking.
            {exampleNet && exampleRoom?.hourlyRate && (
              <> At <strong>₹{exampleRoom.hourlyRate}/hr</strong>, you receive <strong>₹{exampleNet}/hr</strong> net.</>
            )}
            {' '}Settled directly to your bank account.
          </p>
          <p className="text-xs text-navy-400 mt-1">
            Rate based on your <strong className="capitalize">{category}</strong> property category. Custom rates can be set by EzyHotels admin.
          </p>
        </div>
      </div>

      {/* Room cards */}
      <div className="space-y-4">
        {rooms.map((room) => (
          <RoomCard
            key={room.id}
            room={room}
            bookingPolicy={bookingPolicy}
            dormitoryProperty={isDormitory}
            minBookingHours={minStay}
            onUpdate={(updated) => setRooms((prev) => prev.map((r) => r.id === room.id ? updated : r))}
            onDelete={() => setRooms((prev) => prev.filter((r) => r.id !== room.id))}
          />
        ))}
        <Button variant="outline" type="button" onClick={addRoom} className="w-full" disabled={freeTypes.length === 0}>
          <Plus size={15} className="mr-1" /> {freeTypes.length === 0 ? 'All four room types added' : `Add ${FIXED_ROOM_TYPE_LABELS[freeTypes[0]]} rooms`}
        </Button>
      </div>

      {/* Banquet seating capacity — only for banquet properties */}
      {isBanquet && (
        <Card>
          <h2 className="font-display font-bold text-navy-900 mb-1">Seating capacity</h2>
          <p className="text-xs text-navy-500 mb-4">Banquet properties must declare their guest seating capacity (50–5000).</p>
          <FieldWrapper
            label="Maximum seating capacity"
            required
            error={
              typeof seatingCapacity !== 'number' || seatingCapacity < 50 || seatingCapacity > 5000
                ? 'Enter a value between 50 and 5000'
                : undefined
            }
          >
            <Input
              type="number"
              min={50}
              max={5000}
              value={seatingCapacity ?? ''}
              onChange={(e) => {
                const capacity = e.target.value === '' ? undefined : Number(e.target.value)
                setSeatingCapacity(capacity)
                const details = { ...step2Data?.detailsByType?.banquet }
                if (capacity === undefined) delete details.seatingCapacity
                else details.seatingCapacity = capacity
                useOnboardingStore.getState().saveStepData(2, { ...step2Data, detailsByType: { ...step2Data?.detailsByType, banquet: details } })
              }}
              className="w-48"
              placeholder="e.g. 250"
            />
          </FieldWrapper>
        </Card>
      )}

      {/* House rules — category-defining data for pay-by-hour bookings */}
      <Card>
        <h2 className="font-display font-bold text-navy-900 mb-1">House rules</h2>
        <p className="text-xs text-navy-500 mb-4">
          These policies shape which guests and bookings your property accepts. They appear on your public listing.
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {HOUSE_RULE_FIELDS.map(({ key, label, options }) => (
            <FieldWrapper key={key} label={label} required>
              <Select
                value={houseRules[key] as string}
                onChange={(e) => setHouseRules((prev) => ({ ...prev, [key]: e.target.value }) as HouseRulesData)}
              >
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            </FieldWrapper>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 mt-4">
          <FieldWrapper label="Noise cut-off time" hint="Optional — quiet hours start">
            <Input
              type="time"
              value={houseRules.noiseCutoffTime ?? ''}
              onChange={(e) => setHouseRules((prev) => ({ ...prev, noiseCutoffTime: e.target.value }))}
              className="w-40"
            />
          </FieldWrapper>
          <FieldWrapper label="Alcohol policy note" hint="Optional — max 200 characters">
            <Input
              value={houseRules.alcoholPolicyNote ?? ''}
              onChange={(e) => setHouseRules((prev) => ({ ...prev, alcoholPolicyNote: e.target.value }))}
              maxLength={200}
              placeholder="e.g. Alcohol allowed only in designated lounge"
            />
          </FieldWrapper>
        </div>
      </Card>

    </div>
  )
}

// ── Step 5 — Documents & KYC ────────────────────────────────────────────────

// Contract §3 DocumentType values used by the portal doc lanes.
interface DocValue { type: DocumentType; url: string }

// Require only the documents selected by the shared entity/amenity rules.

export function Step5Documents() {
  const saved = useOnboardingStore(s => s.useSavedCompliance)
  return saved ? <SavedCompliance /> : <DocumentsForm />
}

function DocumentsForm() {
  const draftId = useOnboardingStore((s) => s.draftId)
  const step1Data = useOnboardingStore((s) => s.stepData[1] as Partial<Step1Data> | undefined)
  const amenities = useOnboardingStore((s) => (s.stepData[2] as { amenities?: string[] } | undefined)?.amenities)
  const entity = step1Data?.businessEntity ?? 'individual'
  const hasGST = !!String(step1Data?.gstNumber ?? '').trim()
  const isCompany = entity !== 'individual' && entity !== 'sole_proprietor'

  // docId → uploaded url. Restored from persisted stepData on reload.
  const stored = useOnboardingStore((s) => s.stepData[5] as { docUrls?: Record<string, string> } | undefined)
  const [urls, setUrls] = useState<Record<string, string>>(stored?.docUrls ?? {})
  const pendingUploads = useRef(new Set<string>())

  const DOCS = documentRequirements(entity, hasGST, amenities)

  // Server-ready documents array (docId already resolved to DocumentType).
  const documents: DocValue[] = DOCS.filter((d) => urls[d.id]).map((d) => ({ type: d.type, url: urls[d.id] }))

  const validate = async () => {
    if (pendingUploads.current.size) { toast.error('Wait for document uploads to finish.'); return false }
    const missing = DOCS.find((document) => document.required && !urls[document.id])
    if (missing) {
      toast.error(`Upload ${missing.label} before continuing.`)
      return false
    }
    const result = docsGateSchema.safeParse(documents)
    if (!result.success) {
      toast.error(result.error.issues[0]?.message ?? 'Upload the required documents.')
      return false
    }
    return true
  }

  const { triggerSave } = useOnboardingAutoSave(5, validate)
  useAutoSaveSnapshot({ docUrls: urls, documents }, triggerSave)

  const required = DOCS.filter((d) => d.required)
  const uploaded = required.filter((d) => urls[d.id])

  return (
    <div className="space-y-6">
      <StepHeader step={5} title="Documents & KYC" subtitle="Upload identity, ownership, tax, and safety documents. All files are encrypted and GDPR-compliant." />
      <TwoCol side={
        <div className="space-y-4">
          <SideNote icon={Shield} title="Data security" body="Your documents are encrypted at rest using AES-256. Only our KYC team can access them during verification." />
          <div className="rounded-(--radius-lg) border border-border bg-white p-4">
            <p className="text-sm font-semibold text-navy-900 mb-2">Required for {entity === 'individual' ? 'individuals' : 'companies'}</p>
            <p className="text-xs text-navy-500">
              {isCompany
                ? 'Company registrations need company PAN, Aadhaar front and back, business licence, ownership proof, cancelled cheque, and entity registration documents. GST and Udyam certificates are optional.'
                : 'Individual listings need PAN, Aadhaar front and back, business licence, ownership proof, and a cancelled cheque. GST and Udyam certificates are optional.'}
            </p>
            <div className="mt-3 flex items-center gap-2">
              <div className="h-1.5 flex-1 bg-navy-100 rounded-full overflow-hidden">
                <div className="h-full bg-primary-600 rounded-full transition-all" style={{ width: `${required.length ? (uploaded.length / required.length) * 100 : 0}%` }} />
              </div>
              <span className="text-xs font-bold text-navy-700">{uploaded.length}/{required.length}</span>
            </div>
          </div>
        </div>
      }>
        <div className="grid gap-4 md:grid-cols-2">
          {DOCS.map(({ id, label, required: req }) => (
            <div key={id} className="space-y-1">
              <DocumentUploader
                label={label}
                accept={id === 'owner_photo' ? '.jpg,.jpeg,.png' : '.pdf,.jpg,.jpeg,.png'}
                maxSizeMB={10}
                required={req}
                value={urls[id]}
                onBusyChange={(pending) => { if (pending) pendingUploads.current.add(id); else pendingUploads.current.delete(id) }}
                onRemove={() => setUrls((prev) => { const next = { ...prev }; delete next[id]; return next })}
                onUpload={async (file) => {
                  if (!draftId) throw new Error('Create the property draft before uploading documents')
                  const { url } = await uploadFile(file, draftId, 'document')
                  setUrls((prev) => ({ ...prev, [id]: url }))
                  toast.success(`${label} uploaded`)
                }}
              />
            </div>
          ))}
        </div>
      </TwoCol>
    </div>
  )
}

// ── Step 6 — Bank & payouts ─────────────────────────────────────────────────


export function Step6BankAccount() {
  const saved = useOnboardingStore(s => s.useSavedCompliance)
  return saved ? <SavedCompliance /> : <BankForm />
}

function BankForm() {
  const stored = useOnboardingStore((s) => s.stepData[6] as Partial<Step6Data> | undefined)
  const { register, watch, setValue, trigger, formState: { errors } } = useForm<Step6Data>({
    resolver: zodResolver(step6Schema),
    defaultValues: {
      accountHolderName: stored?.accountHolderName ?? '',
      accountNumber: stored?.accountNumber ?? '',
      ifscCode: stored?.ifscCode ?? '',
      bankName: stored?.bankName ?? '',
      accountType: stored?.accountType ?? 'savings',
      pan: stored?.pan ?? '',
      settlementPreference: stored?.settlementPreference ?? 'd1',
      tdsConsent: stored?.tdsConsent ?? false,
      tcAccepted: stored?.tcAccepted ?? false,
      formCAcknowledged: stored?.formCAcknowledged ?? false,
    },
  })

  const values = watch()
  const { triggerSave } = useOnboardingAutoSave(6, () => trigger())
  useAutoSaveSnapshot(values as Record<string, unknown>, triggerSave)

  const [ifscStatus, setIfscStatus] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle')
  const [bankBranch, setBankBranch] = useState('')
  const [ifscError, setIfscError] = useState('')
  const ifscRequest = useRef(0)

  const lookupIFSC = async () => {
    const request = ++ifscRequest.current
    const code = watch('ifscCode').trim().toUpperCase()
    setValue('ifscCode', code, { shouldValidate: true })
    setBankBranch('')
    if (!code.match(/^[A-Z]{4}0[A-Z0-9]{6}$/)) { setIfscStatus('idle'); return }
    setIfscStatus('loading')
    try {
      const res = await verifyIFSC(code)
      if (request !== ifscRequest.current || watch('ifscCode') !== code) return
      setValue('bankName', res.bank, { shouldValidate: true })
      setBankBranch(`${res.branch}, ${res.city}`)
      setIfscStatus('ok')
    } catch (error) {
      if (request !== ifscRequest.current || watch('ifscCode') !== code) return
      setIfscStatus('error')
      setIfscError(error instanceof Error ? error.message : 'IFSC lookup is unavailable. Enter the bank name manually.')
    }
  }

  return (
    <div className="space-y-6">
      <StepHeader step={6} title="Bank & payouts" subtitle="Add the bank account where your D+1 settlements will land. Must match the verified owner or business name." />
      <TwoCol side={
        <div className="space-y-4">
          <SideNote icon={Shield} title="Bank-grade security" body="Your account details are encrypted and reviewed securely before your first payout." />
          <div className="rounded-(--radius-lg) border border-border bg-white p-4 space-y-3">
            <p className="text-sm font-semibold text-navy-900">Settlement timeline</p>
            <div className="space-y-2 text-xs text-navy-600">
              <div className="flex gap-2"><span className="text-primary-600 font-bold">Next business day</span><span>Payment lands on the next business day after checkout</span></div>
              <div className="flex gap-2"><span className="text-navy-400 font-bold">GST</span><span>Commission invoice issued if GSTIN provided in Step 1</span></div>
              <div className="flex gap-2"><span className="text-navy-400 font-bold">TDS</span><span>1% TDS deducted when monthly payouts exceed ₹30,000</span></div>
            </div>
          </div>
        </div>
      }>
        <div className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <FieldWrapper label="Account holder name" required error={errors.accountHolderName?.message} hint="Must match PAN / GST records exactly">
              <Input {...register('accountHolderName')} error={!!errors.accountHolderName} />
            </FieldWrapper>
            <FieldWrapper label="Account type" required>
              <Select {...register('accountType')}>
                <option value="savings">Savings account</option>
                <option value="current">Current account</option>
                <option value="cash_credit">Cash Credit (Loan)</option>
                <option value="other">Other Account</option>
              </Select>
            </FieldWrapper>
            <FieldWrapper label="Account number" required error={errors.accountNumber?.message} className="sm:col-span-2">
              <Input {...register('accountNumber')} type="password" className="font-mono" error={!!errors.accountNumber} />
            </FieldWrapper>

            <FieldWrapper label="IFSC code" required error={errors.ifscCode?.message}>
              <div className="flex gap-2">
                <Input
                  {...register('ifscCode', {
                    setValueAs: (value: string) => value.trim().toUpperCase(),
                    onChange: () => { ifscRequest.current++; setIfscStatus('idle'); setBankBranch(''); setValue('bankName', '') },
                    onBlur: lookupIFSC,
                  })}
                  className="font-mono uppercase"
                  placeholder="HDFC0001234"
                  error={!!errors.ifscCode}
                />
                <Button type="button" variant="outline" size="sm" onClick={lookupIFSC} disabled={ifscStatus === 'loading'} aria-label="Look up IFSC code">
                  {ifscStatus === 'loading' ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
                </Button>
              </div>
              {ifscStatus === 'ok' && <p className="text-xs text-success-700 mt-1">✓ {bankBranch}</p>}
              {ifscStatus === 'error' && <p role="alert" className="text-xs text-error-500 mt-1">{ifscError}</p>}
            </FieldWrapper>

            <FieldWrapper label="Bank name" required error={errors.bankName?.message}>
              <Input {...register('bankName')} placeholder="Auto-filled from IFSC" error={!!errors.bankName} />
            </FieldWrapper>
          </div>

          {/* No bank-verification provider is connected yet, so nothing is claimed as verified here. */}
          <div className="rounded-[12px] border border-border bg-navy-50 p-4">
            <p className="font-semibold text-navy-900 text-sm">Check these details carefully</p>
            <p className="text-xs text-navy-500 mt-0.5">Payouts go to this account. Match the account number and IFSC with your cheque book or bank app.</p>
          </div>

          <FieldWrapper label="Settlement preference">
            <Select {...register('settlementPreference')} aria-label="Settlement preference" className="w-full sm:w-80">
              <option value="d1">Booking settlement — next business day</option>
              <option value="weekly">Weekly consolidated — every Monday</option>
            </Select>
          </FieldWrapper>

          {/* TDS consent */}
          <label className="flex items-start gap-3 cursor-pointer rounded-[10px] border border-border p-4 hover:bg-navy-50">
            <input {...register('tdsConsent')} type="checkbox" className="mt-0.5 h-4 w-4 accent-primary-600 shrink-0" />
            <span className="text-sm text-navy-600">
              I understand that TDS of 1% will be deducted at source when my monthly settlements exceed ₹30,000, as per Indian tax regulations.
              A Form 16A will be issued quarterly.
            </span>
          </label>

          {/* Legal & declarations */}
          <div className="border-t border-border pt-5 space-y-4">
            <p className="text-sm font-semibold text-navy-800">Legal & declarations</p>
            <FieldWrapper label="PAN (of owner / business)" required error={errors.pan?.message} hint="10-character PAN, e.g. ABCDE1234F" className="sm:w-72">
              <Input
                {...register('pan', { setValueAs: (v) => (typeof v === 'string' ? v.toUpperCase() : v) })}
                placeholder="ABCDE1234F"
                maxLength={10}
                className="font-mono uppercase"
                error={!!errors.pan}
              />
            </FieldWrapper>

            <label className="flex items-start gap-3 cursor-pointer rounded-[10px] border border-border p-4 hover:bg-navy-50">
              <input {...register('tcAccepted')} type="checkbox" className="mt-0.5 h-4 w-4 accent-primary-600 shrink-0" />
              <span className="text-sm text-navy-600">
                I accept EzyHotels's <a href={`${(import.meta.env.VITE_WEB_URL || (import.meta.env.PROD ? 'https://ezyhotels.com' : 'http://localhost:3001')).replace(/\/+$/, '')}/partner-terms`} target="_blank" rel="noopener noreferrer" className="text-primary-600 font-semibold hover:underline">Partner Terms &amp; Conditions</a> and Commission Schedule.
              </span>
            </label>
            {errors.tcAccepted && <p className="text-xs text-error-500 -mt-2">{errors.tcAccepted.message}</p>}

            <label className="flex items-start gap-3 cursor-pointer rounded-[10px] border border-border p-4 hover:bg-navy-50">
              <input {...register('formCAcknowledged')} type="checkbox" className="mt-0.5 h-4 w-4 accent-primary-600 shrink-0" />
              <span className="text-sm text-navy-600">
                I acknowledge my obligation to file <strong>Form C</strong> (foreign guest registration) with local authorities where applicable.
              </span>
            </label>
            {errors.formCAcknowledged && <p className="text-xs text-error-500 -mt-2">{errors.formCAcknowledged.message}</p>}
          </div>
        </div>
      </TwoCol>
    </div>
  )
}

// ── Step 7 — Review & submit ────────────────────────────────────────────────

interface SubmitErrorBody {
  statusCode?: number
  message?: string
  error?: { step?: number; errors?: Array<{ field?: string; constraints?: string[] }> } | string
}

// Turn the server's structured submit rejection into a specific, actionable
// message (e.g. "Step 3: hourlyRate is required for this booking policy")
// instead of a generic "submission failed".
function describeSubmitError(data: SubmitErrorBody | undefined): string {
  const e = data?.error
  if (e && typeof e === 'object' && Array.isArray(e.errors) && e.errors.length > 0) {
    const first = e.errors[0]
    const detail = first.constraints?.[0] ?? `${first.field ?? 'A field'} is invalid`
    return e.step ? `Step ${e.step}: ${detail}` : detail
  }
  return data?.message ?? 'Submission failed. Please review your details and try again.'
}

function describeProgressSaveError(error: unknown): string {
  const data = (error as { response?: { data?: SubmitErrorBody } })?.response?.data
  if (data) return describeSubmitError(data)
  return 'Failed to save progress. Please try again.'
}

export function Step7ReviewSubmit() {
  const stepData = useOnboardingStore((s) => s.stepData)
  const savedCompliance = useOnboardingStore(s => s.useSavedCompliance ? s.savedCompliance : null)
  const s1 = stepData[1] as Partial<Step1Data> | undefined
  const s2 = stepData[2] as Partial<Step2Data> | undefined
  const s3 = stepData[3] as { photos?: Array<{ url?: string }> } | undefined
  const s5 = stepData[5] as { documents?: Array<{ type?: string; url?: string }> } | undefined
  const s4 = stepData[4] as { rooms?: RoomData[] } | undefined
  const s6 = stepData[6] as Partial<Step6Data> | undefined

  const [agreed, setAgreed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const navigate = useNavigate()
  const completeStep = useOnboardingStore((s) => s.completeStep)

  const commission = COMMISSION_BY_CATEGORY[s1?.propertyCategory ?? 'mid'] ?? PLATFORM_COMMISSION

  const completed = completedOnboardingSteps(stepData, savedCompliance ?? false)
  const CHECKLIST = [
    {
      step: 1, icon: Home, label: 'Owner identity',
      summary: s1?.ownerName ? `${s1.ownerName} · ${s1.businessEntity?.toUpperCase()} · ${s1.propertyCategory?.toUpperCase()} category` : 'Not completed',
      ok: completed.includes(1),
    },
    {
      step: 2, icon: MapPin, label: 'Property info & amenities',
      summary: s2?.propertyName
        ? `${s2.propertyName} · ${s2.city} · ${s2.amenities?.length ?? 0} amenities · ${s2.bookingPolicy?.replace('_', ' ')}`
        : 'Not completed',
      ok: completed.includes(2),
    },
    {
      step: 3, icon: Camera, label: 'Media & gallery',
      summary: s3?.photos?.length ? `${s3.photos.length} photo${s3.photos.length > 1 ? 's' : ''} uploaded` : 'Not completed',
      ok: completed.includes(3),
    },
    {
      step: 4, icon: IndianRupee, label: 'Rooms & pricing',
      summary: s4?.rooms?.length
        ? `${s4.rooms.length} room type${s4.rooms.length > 1 ? 's' : ''} · Commission ${commission}%`
        : 'Not completed',
      ok: completed.includes(4),
    },
    {
      step: 5, icon: FileText, label: 'Documents & KYC',
      summary: savedCompliance ? `${savedCompliance.documents.length} saved documents` : s5?.documents?.length ? `${s5.documents.length} document${s5.documents.length > 1 ? 's' : ''} uploaded` : 'Not completed',
      ok: completed.includes(5),
    },
    {
      step: 6, icon: CreditCard, label: 'Bank & payouts',
      summary: savedCompliance ? `${savedCompliance.accountHolderName} - ${savedCompliance.bankAccountNumberMasked}` : s6?.bankName
        ? `${s6.accountHolderName} · ${s6.bankName} · ${s6.settlementPreference === 'd1' ? 'D+1 settlement' : 'Weekly settlement'}`
        : 'Not completed',
      ok: completed.includes(6),
    },
  ]

  const allOk = CHECKLIST.every((c) => c.ok)

  const handleSubmit = async () => {
    if (!agreed) { toast.error('Please accept the declaration before submitting'); return }
    const currentState = useOnboardingStore.getState()
    const draftId = currentState.draftId
    if (!draftId) { toast.error('No draft found — please complete the onboarding steps first.'); return }
    const step5 = completeServerSteps(currentState.stepData).find(({ step }) => step === 5)
    if (!step5 && !currentState.useSavedCompliance) {
      toast.error('Step 5 is incomplete. Please upload the required documents and complete the payout details.')
      return
    }
    setSubmitting(true)
    try {
      await useOnboardingStore.getState().onBeforeNext?.()
      if (step5 && !currentState.useSavedCompliance) await saveOnboardingStep(draftId, 5, step5.payload)
      await submitApplication()
      completeStep(7)
      toast.success('Application submitted! Verification takes 24 hours.')
      navigate({ to: '/owner/status' })
    } catch (err) {
      const data = (err as { response?: { data?: SubmitErrorBody } })?.response?.data
      // Already submitted/approved → not an error the owner can fix; send them to status.
      if (data?.statusCode === 409) {
        toast.error(data.message ?? 'This property has already been submitted.')
        navigate({ to: '/owner/status' })
      } else {
        // Surface the exact step + field the server rejected instead of a generic message.
        toast.error(describeSubmitError(data))
      }
    } finally {
      setSubmitting(false)
    }
  }

  const estimatedEarning = (() => {
    if (s2?.bookingPolicy === 'fullday') return null
    const rooms = s4?.rooms ?? []
    if (!rooms.some(room => room.hourlyRate)) return null
    const avgHourly = rooms.reduce((sum, r) => sum + (r.hourlyRate ?? 0), 0) / rooms.filter((r) => r.hourlyRate).length
    const net = avgHourly * (1 - commission / 100)
    return { gross: Math.round(avgHourly), net: Math.round(net) }
  })()

  return (
    <div className="space-y-6">
      <StepHeader step={7} title="Review & submit" subtitle="One final check before the EzyHotels verification team reviews your listing." />
      <PropertyDetailsSummary propertyType={s2?.propertyType ?? ''} value={s2?.detailsByType?.[s2?.propertyType ?? '']} />

      {/* Earnings summary */}
      {estimatedEarning && (
        <div className="rounded-(--radius-lg) border border-primary-200 bg-primary-50 p-5">
          <p className="font-display font-bold text-navy-900 mb-1">Estimated earnings preview</p>
          <p className="text-sm text-navy-600">
            At an average hourly rate of <strong>₹{estimatedEarning.gross}/hr</strong> with {commission}% commission,
            you receive <strong>₹{estimatedEarning.net}/hr</strong> per booking. At 70% occupancy that's approximately{' '}
            <strong>₹{formatINR(Math.round(estimatedEarning.net * 6 * 22))}/month</strong>.
          </p>
        </div>
      )}

      {/* Checklist */}
      <Card>
        <div className="grid gap-3 md:grid-cols-2">
          {CHECKLIST.map(({ step, icon: Icon, label, summary, ok }) => (
            <div
              key={label}
              className={cn(
                'flex items-start gap-3 rounded-[10px] border p-4 cursor-pointer hover:bg-navy-50 transition-colors',
                ok ? 'border-success-200' : 'border-warning-400 bg-warning-50'
              )}
              onClick={() => navigate({ to: `/owner/onboarding/step${step}` })}
            >
              <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px]', ok ? 'bg-success-50 text-success-700' : 'bg-warning-50 text-warning-600')}>
                {ok ? <CheckCircle size={18} /> : <Icon size={18} />}
              </span>
              <div className="min-w-0">
                <p className="font-semibold text-navy-900 text-sm">{label}</p>
                <p className="text-xs text-navy-500 truncate mt-0.5">{summary}</p>
                {!ok && <p className="text-[11px] text-warning-600 font-semibold mt-0.5">↗ Click to complete</p>}
              </div>
            </div>
          ))}

          <div className="flex items-start gap-3 rounded-[10px] border border-border p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-navy-50 text-navy-500">
              <Upload size={18} />
            </span>
            <div>
              <p className="font-semibold text-navy-900 text-sm">What happens next?</p>
              <p className="text-xs text-navy-500 mt-0.5">Verification: 24–48 hours · Email notification · Live within 72 hours</p>
            </div>
          </div>
        </div>
      </Card>

      {s2?.propertyType === 'other' && s2.otherAccommodation && (
        <Card><h2 className="font-display font-bold text-navy-900 mb-4">Other accommodation facilities</h2><OtherAccommodationSummary value={s2.otherAccommodation} /></Card>
      )}
      {s4?.rooms?.filter((room) => room.type === 'dorm' && room.dormitory).map((room) => (
        <Card key={room.id}><h2 className="font-display font-bold text-navy-900 mb-4">Dormitory — {room.name}</h2><DormitorySummary value={room.dormitory!} /></Card>
      ))}

      <Card>
        <h2 className="font-display font-bold text-navy-900 mb-3">Reception contact</h2>
        <p className="text-sm text-navy-600">Office Reception mobile number: <strong>{s2?.receptionMobile || 'Required'}</strong></p>
        <p className="text-sm text-navy-600 mt-2">Reception landline number: <strong>{s2?.receptionLandline || 'Not provided (optional)'}</strong></p>
      </Card>

      {/* Declaration */}
      <div className="rounded-(--radius-lg) border border-border bg-white p-5 shadow-1">
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-0.5 h-5 w-5 accent-primary-600 shrink-0"
          />
          <span className="text-sm text-navy-700 leading-relaxed">
            I confirm that all information provided is accurate and up-to-date. I am the legal owner or authorised representative of this property
            and I accept EzyHotels's{' '}
            <a href="#" className="text-primary-600 font-semibold hover:underline">Partner Terms</a>,{' '}
            <a href="#" className="text-primary-600 font-semibold hover:underline">Privacy Policy</a>, and{' '}
            <a href="#" className="text-primary-600 font-semibold hover:underline">Commission Schedule</a>.
          </span>
        </label>

        {!allOk && (
          <div className="mt-4 rounded-[10px] bg-warning-50 border border-warning-400 px-4 py-3 text-sm text-warning-600 font-medium">
            ⚠️ Some sections are incomplete. You can still submit, but verification may take longer.
          </div>
        )}

        <Button
          className="w-full mt-4"
          size="lg"
          disabled={!agreed || submitting}
          loading={submitting}
          onClick={handleSubmit}
        >
          {submitting ? 'Submitting…' : 'Submit for review →'}
        </Button>
      </div>
    </div>
  )
}
