import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/useAuth'
import { usePropertyStore } from '@/store/property.store'
import { useOnboardingStore } from '@/store/onboarding.store'
import { createPropertyDraft } from '@/lib/portal-api'
import { apiErrorMessage } from '@/lib/api-error'
import type { OnboardingStatus, PartnerProperty } from '@/types'
import { PageHeader, Panel, StatusChip } from './owner-ui'
import { cn } from '@/lib/utils'

type Tone = 'green' | 'amber' | 'red' | 'grey'

interface CardView {
  chip: string
  tone: Tone
  line: string
  cta: string
  onboarding: OnboardingStatus
  target: 'dashboard' | 'onboarding' | 'status'
}

/** How a property's server status shows on its card, and where its button goes. */
function viewFor(p: PartnerProperty): CardView {
  const ref = p.submissionRef ? ` · ref ${p.submissionRef}` : ''
  switch (p.status) {
    case 'approved':
      return { chip: 'Live', tone: 'green', line: 'Selling in the guest app.', cta: 'Open', onboarding: 'approved', target: 'dashboard' }
    case 'draft':
      return { chip: 'Setup in progress', tone: 'amber', line: 'Finish the 7 setup steps and submit for review.', cta: 'Continue setup', onboarding: 'in_progress', target: 'onboarding' }
    case 'pending_review':
    case 'escalated':
      return { chip: 'In review', tone: 'amber', line: `Submitted${ref}. EzyHotels usually replies in 2 working days.`, cta: 'View status', onboarding: p.status === 'escalated' ? 'under_review' : 'submitted', target: 'status' }
    case 'needs_revision':
      return { chip: 'Changes requested', tone: 'red', line: `EzyHotels asked for a change${ref}. Fix it and submit again.`, cta: 'See what to fix', onboarding: 'revision_requested', target: 'status' }
    case 'rejected':
      return { chip: 'Not approved', tone: 'red', line: `This listing was not approved${ref}.`, cta: 'View status', onboarding: 'rejected', target: 'status' }
    case 'suspended':
      return { chip: 'Suspended', tone: 'grey', line: 'Hidden from guests. Contact EzyHotels support.', cta: 'View status', onboarding: 'suspended', target: 'status' }
    default:
      return { chip: p.status, tone: 'grey', line: '', cta: 'Open', onboarding: 'in_progress', target: 'status' }
  }
}

const ROLE_LINE: Record<PartnerProperty['role'], string> = {
  OWNER: 'You own this property',
  HOTEL_ADMIN: 'You are a hotel admin here',
  MANAGER: 'You are a manager here',
  STAFF: 'You are on the desk staff here',
}

function shortName(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || 'P'
}

export function OwnerPropertiesPage() {
  const navigate = useNavigate()
  const { user, updateOnboardingStatus } = useAuth()
  const properties = usePropertyStore((s) => s.properties)
  const activePropertyId = usePropertyStore((s) => s.activePropertyId)
  const setProperties = usePropertyStore((s) => s.setProperties)
  const setActive = usePropertyStore((s) => s.setActive)
  const [adding, setAdding] = useState(false)

  const open = (p: PartnerProperty) => {
    const v = viewFor(p)
    setActive(p.id)
    // The portal's approval gate and the status page read the active property's state.
    updateOnboardingStatus(v.onboarding, v.target === 'onboarding' ? 1 : undefined)
    if (v.target === 'dashboard') return navigate({ to: '/owner/today' })
    // The setup wizard and status page work on the onboarding store's draft.
    if (user && p.role === 'OWNER') useOnboardingStore.getState().bindOwner(user.id, p.id)
    if (v.target === 'onboarding') return navigate({ to: '/owner/onboarding/step1' })
    return navigate({ to: '/owner/status' })
  }

  const addProperty = async () => {
    if (!user) return
    setAdding(true)
    try {
      const id = await createPropertyDraft()
      const draft: PartnerProperty = { id, name: 'New property', city: null, status: 'draft', role: 'OWNER', submissionRef: null }
      setProperties([...properties, draft])
      setActive(id)
      useOnboardingStore.getState().bindOwner(user.id, id)
      updateOnboardingStatus('in_progress', 1)
      navigate({ to: '/owner/onboarding/step1' })
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not start a new property. Please try again.'))
    } finally {
      setAdding(false)
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="All properties"
        subtitle="Every property you own or help run. Pick one to work on, or add a new one."
      />
      <div className="grid gap-3.5 [grid-template-columns:repeat(auto-fill,minmax(300px,1fr))]">
        {properties.map((p) => {
          const v = viewFor(p)
          const current = p.id === activePropertyId
          // Managers and staff can only open live properties; setup and review are the owner's.
          const canOpen = v.target === 'dashboard' || p.role === 'OWNER'
          return (
            <Panel key={p.id} className={cn('flex flex-col gap-3', current && 'ring-2 ring-primary-600')} aria-label={p.name} data-testid={`property-card-${p.id}`}>
              <div className="flex items-center gap-2.5">
                <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-navy-900 font-bold text-white">{shortName(p.name)}</span>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-display text-base font-bold text-navy-900">{p.name}</h2>
                  <span className="text-[13px] text-navy-600">{p.city ?? 'City not set yet'}</span>
                </div>
                <StatusChip tone={v.tone}>{v.chip}</StatusChip>
              </div>
              <p className="text-sm text-navy-800">{ROLE_LINE[p.role]}{current ? ' · open now' : ''}</p>
              {v.line && <p className={cn('text-[13px]', v.tone === 'red' ? 'font-semibold text-error-700' : 'text-navy-600')}>{v.line}</p>}
              {canOpen && (
                <Button onClick={() => open(p)} className="self-start bg-[#C74800] hover:bg-primary-700" aria-label={`${v.cta}: ${p.name}`}>
                  {v.cta}
                </Button>
              )}
            </Panel>
          )
        })}
        <button
          type="button"
          onClick={addProperty}
          disabled={adding}
          className="flex min-h-[180px] flex-col items-center justify-center gap-2 rounded-[14px] border-2 border-dashed border-navy-300 bg-navy-50 p-4 font-display text-[15px] font-bold text-[#9A3800] transition-colors hover:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 disabled:opacity-60"
        >
          <Plus size={20} aria-hidden />
          {adding ? 'Starting a new property…' : 'Add a property'}
        </button>
      </div>
      {properties.length === 0 && (
        <p className="text-sm text-navy-600">No properties yet. Add your first property to start the 7-step setup.</p>
      )}
    </div>
  )
}
