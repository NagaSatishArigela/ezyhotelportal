import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FieldWrapper } from '@/components/shared/FieldWrapper'
import { ListHeader } from '@/components/shared/list/DataList'
import { accountInitials } from '@/lib/account-labels'
import { usePageNeedsOwnTitle } from '@/hooks/usePageNeedsOwnTitle'
import { propertyStatusLabel } from '@/lib/property-status'
import { hotelName } from '@/lib/account-labels'
import { useAuth } from '@/hooks/useAuth'
import { accountApi, accountKeys, PASSWORD_HINT, PASSWORD_RULE, type AccountView } from '@/lib/api/account'
import { apiErrorMessage } from '@/lib/api-error'
import { useAuthStore } from '@/store/auth.store'
import { usePropertyStore } from '@/store/property.store'
import type { PropertyRole } from '@/types'

const PROPERTY_ROLE: Record<PropertyRole, string> = {
  OWNER: 'Owner',
  HOTEL_ADMIN: 'Manager',
  MANAGER: 'Manager',
  STAFF: 'Front desk',
}

const GLOBAL_ROLE: Record<string, string> = {
  SUPER_ADMIN: 'Super admin',
  ADMIN: 'Admin',
  SUPPORT: 'Support',
}

function formatPhone(phone: string): string {
  return /^\d{10}$/.test(phone) ? `${phone.slice(0, 5)} ${phone.slice(5)}` : phone
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata',
  })
}

/** Keeps the name and initials in the account menu in step with the profile. */
function syncUser(view: AccountView) {
  const { user, setUser } = useAuthStore.getState()
  if (!user) return
  const name = view.name ?? user.name
  setUser({ ...user, name, email: view.email, phone: view.phone, avatarInitials: accountInitials(name, user.avatarInitials) })
}

function Section({ title, description, children, action }: { title: string; description?: string; children: React.ReactNode; action?: React.ReactNode }) {
  const id = `section-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`
  return (
    <section aria-labelledby={id} className="rounded-[14px] border border-border bg-white p-5 shadow-1">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={id} className="font-display text-base font-bold text-navy-900">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-navy-600">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

function Row({ label, children, action }: { label: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-t border-border py-3 first:border-t-0 first:pt-0 sm:flex-row sm:items-center sm:gap-4">
      <dt className="w-32 shrink-0 text-sm text-navy-500">{label}</dt>
      <dd className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm text-navy-900">{children}</dd>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

export function AccountPage() {
  const ownTitle = usePageNeedsOwnTitle()
  const { user } = useAuth()
  const properties = usePropertyStore((s) => s.properties)
  const qc = useQueryClient()
  const { data: account, isLoading, isError, refetch } = useQuery({ queryKey: accountKeys.me, queryFn: accountApi.get })
  const [dialog, setDialog] = useState<'email' | 'phone' | 'password' | 'signout' | null>(null)

  const done = (view: AccountView, message: string) => {
    qc.setQueryData(accountKeys.me, view)
    syncUser(view)
    toast.success(message)
    setDialog(null)
  }

  const subtitle = 'Your own details and sign-in. Hotel details are in each hotel’s Settings.'

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4" data-testid="account-page">
      {ownTitle ? <ListHeader title="My profile" subtitle={subtitle} /> : <p className="text-sm text-navy-600">{subtitle}</p>}

      {isLoading && (
        <div className="rounded-[14px] border border-border bg-white p-5" aria-busy="true">
          <div className="h-4 w-40 animate-pulse rounded bg-navy-100" />
          <div className="mt-4 h-10 w-full animate-pulse rounded bg-navy-100" />
          <div className="mt-3 h-10 w-full animate-pulse rounded bg-navy-100" />
        </div>
      )}

      {isError && (
        <div role="alert" className="rounded-[14px] border border-error-300 bg-error-50 p-5 text-sm text-error-700">
          We couldn’t load your profile.{' '}
          <button type="button" className="font-semibold underline" onClick={() => void refetch()}>Try again</button>
        </div>
      )}

      {account && (
        <>
          <Section title="Your details">
            <dl>
              <NameRow account={account} onSaved={(v) => done(v, 'Name saved')} />
              <Row
                label="Email"
                action={<Button variant="outline" size="sm" onClick={() => setDialog('email')}>Change</Button>}
              >
                <span className="truncate">{account.email}</span>
                {account.isEmailVerified ? <Badge variant="green">Verified</Badge> : <Badge variant="amber">Not verified</Badge>}
              </Row>
              <Row
                label="Mobile"
                action={<Button variant="outline" size="sm" onClick={() => setDialog('phone')}>Change</Button>}
              >
                <span className="font-mono">{formatPhone(account.phone)}</span>
                {account.isPhoneVerified && <Badge variant="green">Verified</Badge>}
              </Row>
              <Row label="Role">
                {GLOBAL_ROLE[account.globalRole] ? (
                  GLOBAL_ROLE[account.globalRole]
                ) : properties.length ? (
                  <ul className="flex flex-col gap-1">
                    {properties.map((p) => {
                      const name = hotelName(p.name)
                      return (
                        <li key={p.id}>
                          {PROPERTY_ROLE[p.role] ?? 'Team member'} at{' '}
                          {name ? <span className="font-semibold">{name}</span> : 'a new hotel'}
                          {name && p.city ? <span className="text-navy-500"> · {p.city}</span> : null}
                          {p.status !== 'approved' ? (
                            <span className="text-navy-500"> · {name ? propertyStatusLabel(p.status) : 'application not finished'}</span>
                          ) : null}
                        </li>
                      )
                    })}
                  </ul>
                ) : user?.role === 'owner' ? (
                  'Hotel owner'
                ) : (
                  'Team member'
                )}
              </Row>
              <Row label="Joined">{formatWhen(account.createdAt).split(',')[0]}</Row>
            </dl>
          </Section>

          <Section
            title="Password"
            description="Changing it signs you out on every other device."
            action={<Button variant="outline" size="sm" onClick={() => setDialog('password')}>Change password</Button>}
          >
            <p className="text-sm text-navy-600">Forgot it? Sign out and use “Forgot password?” on the sign-in page.</p>
          </Section>

          <SessionsSection onSignOutOthers={() => setDialog('signout')} />

          <EmailDialog open={dialog === 'email'} onClose={() => setDialog(null)} current={account.email} onDone={(v) => done(v, 'Email changed. Check your inbox to verify it.')} />
          <PhoneDialog open={dialog === 'phone'} onClose={() => setDialog(null)} current={account.phone} onDone={(v) => done(v, 'Mobile number changed')} />
          <PasswordDialog open={dialog === 'password'} onClose={() => setDialog(null)} />
          <SignOutOthersDialog open={dialog === 'signout'} onClose={() => setDialog(null)} />
        </>
      )}
    </div>
  )
}

function NameRow({ account, onSaved }: { account: AccountView; onSaved: (v: AccountView) => void }) {
  const [name, setName] = useState(account.name ?? '')
  useEffect(() => setName(account.name ?? ''), [account.name])
  const trimmed = name.trim()
  const changed = trimmed !== (account.name ?? '')
  const invalid = trimmed.length < 2
  const save = useMutation({
    mutationFn: () => accountApi.updateName(trimmed),
    onSuccess: onSaved,
    onError: (e) => toast.error(apiErrorMessage(e, 'Could not save your name. Please try again.')),
  })
  return (
    <Row label="Name">
      <form
        className="flex w-full flex-wrap items-start gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (changed && !invalid) save.mutate()
        }}
      >
        <div className="min-w-[200px] flex-1">
          <Input aria-label="Name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} error={changed && invalid} />
          {changed && invalid && <p className="mt-1 text-xs text-error-700">Name needs at least 2 characters</p>}
        </div>
        {changed && (
          <Button type="submit" size="sm" className="h-11" loading={save.isPending} disabled={invalid}>Save name</Button>
        )}
      </form>
    </Row>
  )
}

function SessionsSection({ onSignOutOthers }: { onSignOutOthers: () => void }) {
  const { data, isLoading } = useQuery({ queryKey: accountKeys.sessions, queryFn: accountApi.sessions })
  const others = (data ?? []).filter((s) => !s.current).length
  return (
    <Section
      title="Signed-in devices"
      description="Where your account is signed in now."
      action={others > 0 ? <Button variant="outline" size="sm" onClick={onSignOutOthers}>Sign out other devices</Button> : undefined}
    >
      {isLoading ? (
        <div className="h-10 w-full animate-pulse rounded bg-navy-100" aria-busy="true" />
      ) : (
        <ul className="flex flex-col">
          {(data ?? []).map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-2 border-t border-border py-2.5 text-sm first:border-t-0 first:pt-0">
              <span className="font-semibold text-navy-900">{s.device}</span>
              {s.current && <Badge variant="green">This device</Badge>}
              <span className="ml-auto text-navy-500">Last active {formatWhen(s.lastActiveAt)}</span>
            </li>
          ))}
          {data && data.length === 0 && <li className="text-sm text-navy-500">No other devices.</li>}
        </ul>
      )}
    </Section>
  )
}

function EmailDialog({ open, onClose, current, onDone }: { open: boolean; onClose: () => void; current: string; onDone: (v: AccountView) => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  useEffect(() => { if (open) { setEmail(''); setPassword('') } }, [open])
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && password.length > 0
  const save = useMutation({
    mutationFn: () => accountApi.changeEmail(email.trim().toLowerCase(), password),
    onSuccess: onDone,
    onError: (e) => toast.error(apiErrorMessage(e, 'Could not change your email. Please try again.')),
  })
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change email</DialogTitle>
          <DialogDescription>Now: {current}. You’ll sign in with the new email from now on.</DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (valid) save.mutate() }}>
          <FieldWrapper label="New email" required>
            <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </FieldWrapper>
          <FieldWrapper label="Current password" hint="To confirm it’s you." required>
            <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </FieldWrapper>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={save.isPending} disabled={!valid}>Change email</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function PhoneDialog({ open, onClose, current, onDone }: { open: boolean; onClose: () => void; current: string; onDone: (v: AccountView) => void }) {
  const [phone, setPhone] = useState('')
  const [otp, setOtp] = useState('')
  const [sent, setSent] = useState(false)
  useEffect(() => { if (open) { setPhone(''); setOtp(''); setSent(false) } }, [open])
  const validPhone = /^[6-9]\d{9}$/.test(phone)
  const send = useMutation({
    mutationFn: () => accountApi.sendPhoneOtp(phone),
    onSuccess: (r) => {
      setSent(true)
      // Staging has no SMS gateway, so the server returns the code there.
      if (r.otp) toast.info(`Staging code: ${r.otp}`)
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'Could not send the code. Please try again.')),
  })
  const verify = useMutation({
    mutationFn: () => accountApi.verifyPhone(phone, otp),
    onSuccess: onDone,
    onError: (e) => toast.error(apiErrorMessage(e, 'That code didn’t work. Please try again.')),
  })
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change mobile number</DialogTitle>
          <DialogDescription>Now: {formatPhone(current)}. We’ll send a 6-digit code to the new number.</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!sent) { if (validPhone) send.mutate() } else if (/^\d{6}$/.test(otp)) verify.mutate()
          }}
        >
          <FieldWrapper label="New mobile number" hint="10 digits, without +91." required>
            <Input inputMode="numeric" autoComplete="tel-national" maxLength={10} value={phone} disabled={sent}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} />
          </FieldWrapper>
          {sent && (
            <FieldWrapper label="Code from the text message" required>
              <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />
            </FieldWrapper>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            {sent && <Button type="button" variant="ghost" onClick={() => { setSent(false); setOtp('') }}>Use another number</Button>}
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            {sent ? (
              <Button type="submit" loading={verify.isPending} disabled={!/^\d{6}$/.test(otp)}>Confirm</Button>
            ) : (
              <Button type="submit" loading={send.isPending} disabled={!validPhone}>Send code</Button>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function PasswordDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const qc = useQueryClient()
  useEffect(() => { if (open) { setCurrent(''); setNext(''); setAgain('') } }, [open])
  const strong = PASSWORD_RULE.test(next)
  const match = next === again
  const save = useMutation({
    mutationFn: () => accountApi.changePassword(current, next),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: accountKeys.sessions })
      toast.success(r.otherSessionsEnded > 0 ? 'Password changed. Your other devices were signed out.' : 'Password changed')
      onClose()
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'Could not change your password. Please try again.')),
  })
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change password</DialogTitle>
          <DialogDescription>Other devices will be signed out. This one stays signed in.</DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (current && strong && match) save.mutate() }}>
          <FieldWrapper label="Current password" required>
            <Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          </FieldWrapper>
          <FieldWrapper label="New password" hint={PASSWORD_HINT} error={next && !strong ? PASSWORD_HINT : undefined} required>
            <Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} error={!!next && !strong} />
          </FieldWrapper>
          <FieldWrapper label="New password again" error={again && !match ? 'The two new passwords are different' : undefined} required>
            <Input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} error={!!again && !match} />
          </FieldWrapper>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={save.isPending} disabled={!current || !strong || !match}>Change password</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function SignOutOthersDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const run = useMutation({
    mutationFn: accountApi.signOutOthers,
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: accountKeys.sessions })
      toast.success(r.ended === 1 ? 'Signed out 1 other device' : `Signed out ${r.ended} other devices`)
      onClose()
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'Could not sign out the other devices. Please try again.')),
  })
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sign out other devices?</DialogTitle>
          <DialogDescription>Anyone using your account on another phone or computer will have to sign in again. This device stays signed in.</DialogDescription>
        </DialogHeader>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" variant="danger" loading={run.isPending} onClick={() => run.mutate()}>Sign out other devices</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
