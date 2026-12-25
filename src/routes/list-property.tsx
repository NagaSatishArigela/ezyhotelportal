import { createFileRoute, redirect } from '@tanstack/react-router'
import { useAuthStore } from '@/store/auth.store'
import { useOnboardingStore } from '@/store/onboarding.store'
import { usePropertyStore } from '@/store/property.store'
import { fetchMyProperties } from '@/lib/api/me'
import { syncAuthToProperty } from '@/lib/partner-session'

/**
 * Entry from the website's "List your property": resume the owner's open
 * application, or start a new one in the wizard.
 */
export const Route = createFileRoute('/list-property')({
  beforeLoad: async () => {
    const { isAuthenticated, user, token } = useAuthStore.getState()
    if (!isAuthenticated || !user || !token) {
      throw redirect({ to: '/login', search: { intent: 'list-property' } })
    }
    if (['admin', 'super_admin', 'support'].includes(user.role)) throw redirect({ to: '/' })
    const properties = await fetchMyProperties()
    if (useAuthStore.getState().user?.id !== user.id) throw redirect({ to: '/login', search: { intent: 'list-property' } })
    const drafts = properties.filter((p) => (p.isApplicant ?? p.role === 'OWNER') && ['draft', 'needs_revision'].includes(p.status))
    usePropertyStore.getState().setProperties(properties)
    // More than one open application: the owner picks one on All properties.
    if (drafts.length > 1) throw redirect({ to: '/owner/properties' })
    const draft = drafts[0]
    if (draft) {
      usePropertyStore.getState().setActive(draft.id)
      syncAuthToProperty(draft)
    } else {
      useOnboardingStore.getState().bindOwner(user.id, undefined)
    }
    throw redirect({ to: '/owner/onboarding/step1' })
  },
  component: () => null,
})
