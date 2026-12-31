import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ArrowLeft } from 'lucide-react'
import { EzyMark, EzyWordmark } from '@/components/brand/EzyLogo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FieldWrapper } from '@/components/shared/FieldWrapper'
import { passwordResetApi, PASSWORD_HINT, PASSWORD_RULE } from '@/lib/api/account'
import { apiErrorMessage } from '@/lib/api-error'

const emailSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
})
type EmailForm = z.infer<typeof emailSchema>

const resetSchema = z
  .object({
    code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code from the email'),
    password: z.string().regex(PASSWORD_RULE, PASSWORD_HINT),
    again: z.string(),
  })
  .refine((v) => v.password === v.again, { message: 'The two passwords are different', path: ['again'] })
type ResetForm = z.infer<typeof resetSchema>

/**
 * Forgot password: we email a 6-digit code, then the person sets a new
 * password with it. Staging has no email, so the server returns the code
 * there and the page shows it.
 */
export function ForgotPasswordPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState<string | null>(null)
  const [stagingCode, setStagingCode] = useState<string | undefined>()
  const [error, setError] = useState('')

  const emailForm = useForm<EmailForm>({ resolver: zodResolver(emailSchema) })
  const resetForm = useForm<ResetForm>({ resolver: zodResolver(resetSchema) })

  const sendCode = async ({ email: value }: EmailForm) => {
    setError('')
    const address = value.trim().toLowerCase()
    try {
      const r = await passwordResetApi.forgot(address)
      setStagingCode(r.code)
      setEmail(address)
    } catch (e) {
      setError(apiErrorMessage(e, 'Could not send the code. Please try again.'))
    }
  }

  const setPassword = async ({ code, password }: ResetForm) => {
    if (!email) return
    setError('')
    try {
      await passwordResetApi.reset(email, code, password)
      await navigate({ to: '/login', search: { reason: 'password-reset' } })
    } catch (e) {
      setError(apiErrorMessage(e, 'Could not change your password. Please try again.'))
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-navy-50 px-4">
      <div className="w-full max-w-md">
        <div className="rounded-(--radius-xl) border border-border bg-white p-8 shadow-3">
          <div className="mb-8 flex items-center gap-2">
            <EzyMark size={34} className="shrink-0" />
            <EzyWordmark className="font-display font-bold" />
          </div>

          {!email ? (
            <>
              <h1 className="mb-1 font-display text-2xl font-bold text-navy-900">Forgot password?</h1>
              <p className="mb-7 text-sm text-navy-500">Enter the email you sign in with, and we’ll email you a 6-digit code.</p>
              <form onSubmit={emailForm.handleSubmit(sendCode)} className="space-y-4" noValidate>
                <FieldWrapper label="Email address" error={emailForm.formState.errors.email?.message} required>
                  <Input
                    {...emailForm.register('email')}
                    type="email"
                    placeholder="you@example.com"
                    autoComplete="email"
                    autoFocus
                    error={!!emailForm.formState.errors.email}
                  />
                </FieldWrapper>
                {error && <p role="alert" className="text-sm text-error-700">{error}</p>}
                <Button type="submit" block loading={emailForm.formState.isSubmitting}>Email me a code</Button>
              </form>
            </>
          ) : (
            <>
              <h1 className="mb-1 font-display text-2xl font-bold text-navy-900">Set a new password</h1>
              <p className="mb-5 text-sm text-navy-500">
                If <span className="font-semibold text-navy-900">{email}</span> has an account, we’ve emailed a code to it. The code works for 15 minutes.
              </p>
              {stagingCode && (
                <p role="status" data-testid="staging-reset-code" className="mb-5 rounded-[10px] border border-navy-200 bg-navy-50 px-3.5 py-2.5 text-sm text-navy-700">
                  Staging has no email, so here is the code: <span className="font-mono font-semibold">{stagingCode}</span>
                </p>
              )}
              <form onSubmit={resetForm.handleSubmit(setPassword)} className="space-y-4" noValidate>
                <FieldWrapper label="Code from the email" error={resetForm.formState.errors.code?.message} required>
                  <Input {...resetForm.register('code')} inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus error={!!resetForm.formState.errors.code} />
                </FieldWrapper>
                <FieldWrapper label="New password" hint={PASSWORD_HINT} error={resetForm.formState.errors.password?.message} required>
                  <Input {...resetForm.register('password')} type="password" autoComplete="new-password" error={!!resetForm.formState.errors.password} />
                </FieldWrapper>
                <FieldWrapper label="New password again" error={resetForm.formState.errors.again?.message} required>
                  <Input {...resetForm.register('again')} type="password" autoComplete="new-password" error={!!resetForm.formState.errors.again} />
                </FieldWrapper>
                {error && <p role="alert" className="text-sm text-error-700">{error}</p>}
                <Button type="submit" block loading={resetForm.formState.isSubmitting}>Set new password</Button>
                <p className="text-xs text-navy-500">
                  No email? Check spam, or{' '}
                  <button type="button" className="font-semibold text-primary-600 hover:underline" onClick={() => { setEmail(null); setError('') }}>
                    ask for a new code
                  </button>
                  .
                </p>
              </form>
            </>
          )}

          <div className="mt-6 border-t border-border pt-5">
            <Link to="/login" className="inline-flex items-center gap-1.5 text-sm text-navy-500 transition-colors hover:text-navy-900">
              <ArrowLeft size={14} aria-hidden />
              Back to sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
