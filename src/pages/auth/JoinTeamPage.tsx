import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { EzyMark, EzyWordmark } from '@/components/brand/EzyLogo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuthStore } from '@/store/auth.store'
import { usePropertyStore } from '@/store/property.store'
import {
  normaliseInviteCode,
  teamJoinApi,
  type ServerTokens,
  type ServerUser,
} from '@/lib/api/ownerTeam'
import { apiErrorMessage } from '@/lib/api-error'
import { partnerLandingPath, portalRoleFor, resolvePartnerRole, withJoined } from '@/lib/partner-session'
import type { OnboardingStatus, PartnerProperty, User } from '@/types'

const codeField = z.string().transform(normaliseInviteCode).pipe(z.string().regex(/^[A-Z0-9]{8}$/, 'The invite code has 8 letters and numbers'))
const phoneField = z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter the 10-digit mobile number the owner invited')

const startSchema = z.object({ code: codeField, phone: phoneField })
const otpSchema = z.object({ otp: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code from the SMS') })
const detailsSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter your name').max(120),
    email: z.string().trim().email('Enter a valid email address'),
    password: z
      .string()
      .min(8, 'At least 8 characters')
      .max(128)
      .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/, 'Use upper and lower case letters, a number and a symbol'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'The passwords do not match' })
const acceptSchema = z.object({ code: codeField })

type StartIn = z.input<typeof startSchema>
type StartOut = z.output<typeof startSchema>
type OtpForm = z.infer<typeof otpSchema>
type DetailsForm = z.infer<typeof detailsSchema>
type AcceptIn = z.input<typeof acceptSchema>
type AcceptOut = z.output<typeof acceptSchema>

function onboardingFor(status: string | undefined): OnboardingStatus {
  switch (status) {
    case 'approved': return 'approved'
    case 'pending_review': return 'submitted'
    case 'needs_revision': return 'revision_requested'
    case 'rejected': return 'rejected'
    case 'suspended': return 'suspended'
    case 'escalated': return 'under_review'
    case 'draft': return 'in_progress'
    default: return 'approved'
  }
}

function initials(name: string): string {
  return name.split(' ').slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('') || name.slice(0, 2).toUpperCase()
}

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-navy-700">{label}</label>
      <div className="mt-1.5">{children}</div>
      {error && <p role="alert" id={`${id}-error`} className="mt-1 text-xs text-error-700">{error}</p>}
    </div>
  )
}

/**
 * /join — a manager or staff member joins a hotel team with the one-time
 * invite code the owner shared. Not logged in: code + phone → OTP → (new
 * account: name, email, password). Logged in: just the code.
 */
export function JoinTeamPage() {
  const navigate = useNavigate()
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const setAuth = useAuthStore((s) => s.setAuth)
  const setProperties = usePropertyStore((s) => s.setProperties)
  const setActive = usePropertyStore((s) => s.setActive)

  const [stage, setStage] = useState<'start' | 'otp' | 'details'>('start')
  const [code, setCode] = useState('')
  const [phone, setPhone] = useState('')
  const [verificationToken, setVerificationToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const startForm = useForm<StartIn, unknown, StartOut>({ resolver: zodResolver(startSchema), defaultValues: { code: '', phone: '' } })
  const otpForm = useForm<OtpForm>({ resolver: zodResolver(otpSchema), defaultValues: { otp: '' } })
  const detailsForm = useForm<DetailsForm>({ resolver: zodResolver(detailsSchema), defaultValues: { name: '', email: '', password: '', confirm: '' } })
  const acceptForm = useForm<AcceptIn, unknown, AcceptOut>({ resolver: zodResolver(acceptSchema), defaultValues: { code: '' } })

  /** Load the user's properties, pick the one just joined, and keep them in the store. */
  const finish = async (accepted: PartnerProperty | null, token?: string): Promise<{ joined?: PartnerProperty; list: PartnerProperty[] }> => {
    let list: PartnerProperty[] = []
    try { list = await teamJoinApi.myProperties(token) } catch { /* the shell loads them again */ }
    list = withJoined(list, accepted)
    const joined = list.find((p) => p.id === accepted?.id)
      ?? list.find((p) => p.role !== 'OWNER')
      ?? list[0]
    setProperties(list)
    if (joined) setActive(joined.id)
    return { joined, list }
  }

  const signIn = async (user: ServerUser, tokens: ServerTokens, accepted: PartnerProperty | null) => {
    const { joined, list } = await finish(accepted, tokens.accessToken)
    const name = user.name ?? user.email.split('@')[0]
    const portalUser: User = {
      id: user.id,
      name,
      email: user.email,
      phone: user.phone,
      role: portalRoleFor(user.globalRole, list),
      avatarInitials: initials(name),
      onboardingStatus: onboardingFor(joined?.status),
      propertyId: joined?.id,
    }
    setAuth(portalUser, tokens.accessToken, false, tokens.refreshToken)
    toast.success(joined ? `You've joined ${joined.name}.` : 'You have joined the team.')
    navigate({ to: partnerLandingPath(portalUser) })
  }

  const run = async (fn: () => Promise<void>, fallback: string) => {
    setBusy(true)
    setProblem(null)
    try { await fn() } catch (err) { setProblem(apiErrorMessage(err, fallback)) } finally { setBusy(false) }
  }

  // ── Logged in: accept with the code only ──
  if (isAuthenticated) {
    return (
      <JoinFrame title="Join a hotel team" subtitle="Enter the invite code the owner gave you. Your phone number must match the invite." showSignIn={false}>
        <form
          noValidate
          className="space-y-4"
          onSubmit={acceptForm.handleSubmit((v) => run(async () => {
            const res = await teamJoinApi.accept(v.code)
            const { joined, list } = await finish(res.property)
            const current = useAuthStore.getState().user
            let landing: ReturnType<typeof partnerLandingPath> = '/owner/today'
            if (current && (current.role === 'owner' || current.role === 'manager')) {
              const next: User = {
                ...current,
                role: resolvePartnerRole(list),
                propertyId: joined?.id ?? current.propertyId,
                onboardingStatus: joined ? onboardingFor(joined.status) : current.onboardingStatus,
              }
              useAuthStore.setState({ user: next })
              landing = partnerLandingPath(next)
            }
            toast.success(joined ? `You've joined ${joined.name}.` : 'You have joined the team.')
            navigate({ to: landing })
          }, 'That code did not work. Check it with the owner.'))}
        >
          <Field id="join-code" label="Invite code" error={acceptForm.formState.errors.code?.message}>
            <Input id="join-code" autoComplete="one-time-code" autoCapitalize="characters" className="font-mono tracking-[0.2em]" {...acceptForm.register('code')} />
          </Field>
          {problem && <p role="alert" className="rounded-[10px] bg-error-50 px-3 py-2 text-sm font-semibold text-error-700">{problem}</p>}
          <Button type="submit" block loading={busy} className="bg-[#C74800] hover:bg-primary-700">Join team</Button>
        </form>
      </JoinFrame>
    )
  }

  return (
    <JoinFrame
      title="Join a hotel team"
      subtitle={stage === 'start'
        ? 'Enter the invite code the owner gave you and the mobile number they invited.'
        : stage === 'otp'
          ? `We sent a 6-digit code by SMS to ${phone}.`
          : 'Set up your login. You will use this email and password to sign in.'}
    >
      {stage === 'start' && (
        <form
          noValidate
          className="space-y-4"
          onSubmit={startForm.handleSubmit((v) => run(async () => {
            await teamJoinApi.sendOtp(v.phone)
            setCode(v.code)
            setPhone(v.phone)
            setStage('otp')
          }, 'We could not send the SMS. Wait a minute and try again.'))}
        >
          <Field id="join-code" label="Invite code" error={startForm.formState.errors.code?.message}>
            <Input id="join-code" autoComplete="one-time-code" autoCapitalize="characters" className="font-mono tracking-[0.2em]" {...startForm.register('code')} />
          </Field>
          <Field id="join-phone" label="Mobile number" error={startForm.formState.errors.phone?.message}>
            <Input id="join-phone" inputMode="numeric" maxLength={10} autoComplete="tel-national" {...startForm.register('phone')} />
          </Field>
          {problem && <p role="alert" className="rounded-[10px] bg-error-50 px-3 py-2 text-sm font-semibold text-error-700">{problem}</p>}
          <Button type="submit" block loading={busy} className="bg-[#C74800] hover:bg-primary-700">Send SMS code</Button>
        </form>
      )}

      {stage === 'otp' && (
        <form
          noValidate
          className="space-y-4"
          onSubmit={otpForm.handleSubmit((v) => run(async () => {
            const res = await teamJoinApi.verifyOtp(phone, v.otp)
            if (res.needsRegistration) {
              setVerificationToken(res.verificationToken)
              setStage('details')
              return
            }
            // Existing account: attach the invite, then sign in.
            const accepted = await teamJoinApi.accept(code, res.tokens.accessToken)
            await signIn(res.user, res.tokens, accepted.property)
          }, 'That SMS code did not work. Check it and try again.'))}
        >
          <Field id="join-otp" label="SMS code" error={otpForm.formState.errors.otp?.message}>
            <Input id="join-otp" inputMode="numeric" maxLength={6} autoComplete="one-time-code" className="font-mono tracking-[0.3em]" {...otpForm.register('otp')} />
          </Field>
          {problem && <p role="alert" className="rounded-[10px] bg-error-50 px-3 py-2 text-sm font-semibold text-error-700">{problem}</p>}
          <Button type="submit" block loading={busy} className="bg-[#C74800] hover:bg-primary-700">Verify</Button>
          <button type="button" className="w-full text-sm font-semibold text-[#9A3800] underline" onClick={() => { setStage('start'); setProblem(null); otpForm.reset() }}>
            Change the code or phone number
          </button>
        </form>
      )}

      {stage === 'details' && (
        <form
          noValidate
          className="space-y-4"
          onSubmit={detailsForm.handleSubmit((v) => run(async () => {
            const res = await teamJoinApi.register({ code, verificationToken, name: v.name, email: v.email, password: v.password })
            await signIn(res.user, res.tokens, null)
          }, 'We could not create your login. Check the details and try again.'))}
        >
          <Field id="join-name" label="Your name" error={detailsForm.formState.errors.name?.message}>
            <Input id="join-name" autoComplete="name" {...detailsForm.register('name')} />
          </Field>
          <Field id="join-email" label="Email" error={detailsForm.formState.errors.email?.message}>
            <Input id="join-email" type="email" autoComplete="email" {...detailsForm.register('email')} />
          </Field>
          <Field id="join-password" label="Password" error={detailsForm.formState.errors.password?.message}>
            <Input id="join-password" type="password" autoComplete="new-password" {...detailsForm.register('password')} />
          </Field>
          <Field id="join-confirm" label="Type the password again" error={detailsForm.formState.errors.confirm?.message}>
            <Input id="join-confirm" type="password" autoComplete="new-password" {...detailsForm.register('confirm')} />
          </Field>
          {problem && <p role="alert" className="rounded-[10px] bg-error-50 px-3 py-2 text-sm font-semibold text-error-700">{problem}</p>}
          <Button type="submit" block loading={busy} className="bg-[#C74800] hover:bg-primary-700">Create login and join</Button>
        </form>
      )}
    </JoinFrame>
  )
}

function JoinFrame({ title, subtitle, children, showSignIn = true }: { title: string; subtitle: string; children: React.ReactNode; showSignIn?: boolean }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-navy-50 px-4 py-12">
      <div className="w-full max-w-sm rounded-[14px] border border-border bg-white p-6 shadow-2">
        <div className="mb-6 flex items-center gap-2.5">
          <EzyMark size={34} className="shrink-0" />
          <div>
            <EzyWordmark className="font-display text-lg font-bold leading-none" />
            <p className="mt-0.5 text-[11px] text-navy-400">Partner Portal</p>
          </div>
        </div>
        <h1 className="font-display text-[22px] font-bold text-navy-900">{title}</h1>
        <p className="mb-5 mt-1 text-sm text-navy-600">{subtitle}</p>
        {children}
        {showSignIn && (
          <p className="mt-6 text-center text-sm text-navy-600">
            Already part of a team? <Link to="/login" className="font-semibold text-[#9A3800] underline">Sign in</Link>
          </p>
        )}
      </div>
    </main>
  )
}
