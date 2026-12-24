import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Copy, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useActiveProperty } from '@/hooks/useActiveProperty'
import { useAuth } from '@/hooks/useAuth'
import { ownerTeamApi, type TeamInvite, type TeamMember } from '@/lib/api/ownerTeam'
import { apiErrorMessage } from '@/lib/api/ownerPath'
import { fmtDateIST } from '@/lib/ist'
import { ErrorBlock, LoadingBlock, NoPropertyNotice, OwnerOnlyNotice, PageHeader, Panel, StatusChip } from './owner-ui'

const ROLE_LABEL: Record<string, string> = { OWNER: 'Owner', MANAGER: 'Manager', STAFF: 'Staff' }

function fmtPhone(p: string): string {
  return /^\d{10}$/.test(p) ? `${p.slice(0, 5)} ${p.slice(5)}` : p
}

const inviteSchema = z.object({
  name: z.string().trim().min(2, 'Enter their name').max(120, 'Keep the name under 120 characters'),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number'),
  email: z.string().trim().email('Enter a valid email, or leave it empty').or(z.literal('')),
  role: z.enum(['MANAGER', 'STAFF']),
})
type InviteForm = z.infer<typeof inviteSchema>

// ── Invite dialog ───────────────────────────────────────────────────────────

/**
 * "Invite a manager": creates a one-time invite code (8 characters, stored
 * hashed on the server, valid 7 days). The code is shown once, here, with a
 * copy button; closing the dialog forgets it.
 */
export function InviteDialog({ propertyId, propertyName, open, onOpenChange }: {
  propertyId: string
  propertyName?: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const qc = useQueryClient()
  const [issued, setIssued] = useState<{ code: string; name: string; phone: string } | null>(null)
  const { register, handleSubmit, reset, formState: { errors } } = useForm<InviteForm>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { name: '', phone: '', email: '', role: 'MANAGER' },
  })

  const create = useMutation({
    mutationFn: (v: InviteForm) =>
      ownerTeamApi.invite(propertyId, { name: v.name, phone: v.phone, email: v.email || undefined, role: v.role }),
    onSuccess: (res, v) => {
      setIssued({ code: res.code, name: v.name, phone: v.phone })
      qc.invalidateQueries({ queryKey: ['owner-team', propertyId] })
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Could not create the invite. Please try again.')),
  })

  const close = (next: boolean) => {
    if (!next) {
      // The code is never shown again once the dialog closes.
      setIssued(null)
      reset()
      create.reset()
    }
    onOpenChange(next)
  }

  const copy = async () => {
    if (!issued) return
    try {
      await navigator.clipboard.writeText(issued.code)
      toast.success('Invite code copied')
    } catch {
      toast.error('Copy failed. Select the code and copy it by hand.')
    }
  }

  const joinUrl = typeof window !== 'undefined' ? `${window.location.origin}/join` : '/join'

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-[480px]">
        {issued ? (
          <>
            <DialogHeader>
              <DialogTitle>Invite code for {issued.name}</DialogTitle>
              <DialogDescription>Shown once. Copy it now.</DialogDescription>
            </DialogHeader>
            <div className="flex items-center gap-3 rounded-[12px] border border-border bg-navy-50 p-4">
              <output className="flex-1 select-all font-mono text-2xl font-bold tracking-[0.2em] text-navy-900" aria-label="Invite code" data-testid="invite-code">
                {issued.code}
              </output>
              <Button type="button" variant="outline" size="sm" onClick={copy} aria-label="Copy invite code">
                <Copy size={14} aria-hidden /> Copy
              </Button>
            </div>
            <p className="mt-3 text-sm text-navy-700" data-testid="invite-share-note">
              Share this code with {issued.name} yourself, by message or in person. They open {joinUrl}, enter the code and
              verify their phone {fmtPhone(issued.phone)} with an OTP. The code works once and expires in 7 days.
            </p>
            <p className="mt-2 text-xs text-navy-600">
              We won't show this code again. If it gets lost, revoke the invite and send a new one.
            </p>
            <div className="mt-5 flex justify-end">
              <Button type="button" onClick={() => close(false)} className="bg-[#C74800] hover:bg-primary-700">Done</Button>
            </div>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Invite a manager</DialogTitle>
              <DialogDescription>
                One login per person{propertyName ? ` at ${propertyName}` : ''}. Never share the desk login.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit((v) => create.mutate(v))} noValidate className="space-y-3" aria-label="Invite a manager">
              <div>
                <label htmlFor="invite-name" className="block text-sm font-semibold text-navy-700">Name</label>
                <Input id="invite-name" className="mt-1.5" autoComplete="off" {...register('name')} aria-invalid={!!errors.name} />
                {errors.name && <p role="alert" className="mt-1 text-xs text-error-700">{errors.name.message}</p>}
              </div>
              <div>
                <label htmlFor="invite-phone" className="block text-sm font-semibold text-navy-700">Mobile number</label>
                <Input id="invite-phone" className="mt-1.5" inputMode="numeric" maxLength={10} placeholder="9848012345" autoComplete="off" {...register('phone')} aria-invalid={!!errors.phone} />
                {errors.phone && <p role="alert" className="mt-1 text-xs text-error-700">{errors.phone.message}</p>}
              </div>
              <div>
                <label htmlFor="invite-email" className="block text-sm font-semibold text-navy-700">Email <span className="font-normal text-navy-500">(optional)</span></label>
                <Input id="invite-email" className="mt-1.5" type="email" autoComplete="off" {...register('email')} aria-invalid={!!errors.email} />
                {errors.email && <p role="alert" className="mt-1 text-xs text-error-700">{errors.email.message}</p>}
              </div>
              <div>
                <label htmlFor="invite-role" className="block text-sm font-semibold text-navy-700">Role</label>
                <Select id="invite-role" className="mt-1.5" {...register('role')}>
                  <option value="MANAGER">Manager</option>
                  <option value="STAFF">Staff</option>
                </Select>
              </div>
              <p className="text-sm text-navy-600">
                Managers and staff run the desk: check-ins, walk-ins, bookings, availability, reviews and disputes.
                They can't change prices, see payouts or manage the team.
              </p>
              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="outline" onClick={() => close(false)}>Cancel</Button>
                <Button type="submit" loading={create.isPending} className="bg-[#C74800] hover:bg-primary-700">Create invite code</Button>
              </div>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

// ── Confirm dialog ──────────────────────────────────────────────────────────

function ConfirmDialog({ title, body, confirmLabel, pending, onConfirm, onCancel }: {
  title: string
  body: string
  confirmLabel: string
  pending: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onCancel() }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{body}</DialogDescription>
        </DialogHeader>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
          <Button type="button" variant="danger" loading={pending} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ── Page ────────────────────────────────────────────────────────────────────

export function OwnerTeamPage() {
  const { propertyId, property, isOwner } = useActiveProperty()
  const { user } = useAuth()
  const qc = useQueryClient()
  const [inviteOpen, setInviteOpen] = useState(false)
  const [removing, setRemoving] = useState<TeamMember | null>(null)
  const [revoking, setRevoking] = useState<TeamInvite | null>(null)

  const { data, isLoading, isError } = useQuery({
    queryKey: ['owner-team', propertyId],
    queryFn: () => ownerTeamApi.list(propertyId as string),
    enabled: !!propertyId && isOwner,
  })

  const remove = useMutation({
    mutationFn: (m: TeamMember) => ownerTeamApi.removeMember(propertyId as string, m.userId),
    onSuccess: (_d, m) => {
      toast.success(`${m.name ?? 'Team member'} was removed and signed out of this property.`)
      setRemoving(null)
      qc.invalidateQueries({ queryKey: ['owner-team', propertyId] })
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Could not remove this person.')),
  })

  const revoke = useMutation({
    mutationFn: (i: TeamInvite) => ownerTeamApi.revokeInvite(propertyId as string, i.id),
    onSuccess: () => {
      toast.success('Invite revoked. The code no longer works.')
      setRevoking(null)
      qc.invalidateQueries({ queryKey: ['owner-team', propertyId] })
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Could not revoke this invite.')),
  })

  if (!propertyId) return <NoPropertyNotice />
  if (!isOwner) return <OwnerOnlyNotice what="the team" />

  const members = data?.members ?? []
  const pending = (data?.invites ?? []).filter((i) => i.status === 'pending')

  return (
    <div className="space-y-5">
      <PageHeader
        title="Team"
        subtitle="One login per person — never share the desk login. Removing someone signs them out of this property everywhere."
        actions={
          <Button onClick={() => setInviteOpen(true)} className="bg-[#C74800] hover:bg-primary-700">
            <UserPlus size={16} aria-hidden /> Invite a manager
          </Button>
        }
      />

      {isLoading ? <LoadingBlock label="Loading the team" /> : isError ? (
        <ErrorBlock>Could not load the team. Refresh the page to try again.</ErrorBlock>
      ) : (
        <>
          <Panel aria-labelledby="team-members-heading">
            <h2 id="team-members-heading" className="mb-3 font-display text-base font-bold text-navy-900">People with access</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="text-xs font-bold uppercase tracking-wider text-navy-500">
                  <tr>
                    <th scope="col" className="py-2 pr-3">Name</th>
                    <th scope="col" className="py-2 pr-3">Role</th>
                    <th scope="col" className="py-2 pr-3">Phone</th>
                    <th scope="col" className="py-2 pr-3">Joined</th>
                    <th scope="col" className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {members.map((m) => {
                    const isMe = m.userId === user?.id
                    return (
                      <tr key={m.userId} data-testid={`team-member-${m.userId}`}>
                        <th scope="row" className="py-3 pr-3 font-semibold text-navy-900">
                          {m.name ?? '—'}
                          {m.email && <span className="block text-xs font-normal text-navy-500">{m.email}</span>}
                        </th>
                        <td className="py-3 pr-3">{ROLE_LABEL[m.role] ?? m.role}</td>
                        <td className="py-3 pr-3 font-mono text-xs">{fmtPhone(m.phone)}</td>
                        <td className="py-3 pr-3 text-navy-600">{fmtDateIST(m.joinedAt)}</td>
                        <td className="py-3 text-right">
                          {isMe ? <span className="text-sm text-navy-600">You</span>
                            : m.role !== 'OWNER' ? (
                              <Button variant="ghost" size="sm" className="text-error-700 underline" onClick={() => setRemoving(m)} aria-label={`Remove ${m.name ?? 'team member'}`}>
                                Remove
                              </Button>
                            ) : null}
                        </td>
                      </tr>
                    )
                  })}
                  {members.length === 0 && (
                    <tr><td colSpan={5} className="py-8 text-center text-navy-500">Only you so far. Invite a manager to run the desk.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel aria-labelledby="team-invites-heading">
            <h2 id="team-invites-heading" className="mb-3 font-display text-base font-bold text-navy-900">Pending invites</h2>
            {pending.length === 0 ? (
              <p className="text-sm text-navy-500">No invites waiting.</p>
            ) : (
              <ul className="divide-y divide-border">
                {pending.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-3 py-3" data-testid={`team-invite-${i.id}`}>
                    <div className="min-w-[200px] flex-1">
                      <p className="font-semibold text-navy-900">{i.name} <span className="font-normal text-navy-600">· {ROLE_LABEL[i.role] ?? i.role}</span></p>
                      <p className="text-xs text-navy-600">{fmtPhone(i.phone)} · invited {fmtDateIST(i.createdAt)} · code expires {fmtDateIST(i.expiresAt)}</p>
                    </div>
                    <StatusChip tone="amber">Invited</StatusChip>
                    <Button variant="ghost" size="sm" className="text-error-700 underline" onClick={() => setRevoking(i)} aria-label={`Revoke the invite for ${i.name}`}>
                      Revoke
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </>
      )}

      <InviteDialog propertyId={propertyId} propertyName={property?.name} open={inviteOpen} onOpenChange={setInviteOpen} />

      {removing && (
        <ConfirmDialog
          title={`Remove ${removing.name ?? 'this person'}?`}
          body={`They lose access to ${property?.name ?? 'this property'} straight away and are signed out of it. Their past desk actions stay in the records.`}
          confirmLabel="Remove"
          pending={remove.isPending}
          onConfirm={() => remove.mutate(removing)}
          onCancel={() => setRemoving(null)}
        />
      )}
      {revoking && (
        <ConfirmDialog
          title={`Revoke the invite for ${revoking.name}?`}
          body="The code stops working. You can send a new invite later."
          confirmLabel="Revoke invite"
          pending={revoke.isPending}
          onConfirm={() => revoke.mutate(revoking)}
          onCancel={() => setRevoking(null)}
        />
      )}
    </div>
  )
}
