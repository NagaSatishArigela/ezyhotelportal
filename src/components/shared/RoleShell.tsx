import { useAuth } from '@/hooks/useAuth'
import { AdminShell } from '@/components/admin/AdminShell'
import { SupportShell } from '@/components/support/SupportShell'
import { SuperAdminShell } from '@/components/super-admin/SuperAdminShell'
import { PartnerShell } from '@/components/partner/PartnerShell'

/** Pages every role shares (My profile) sit inside the signed-in role's own shell. */
export function RoleShell({ children }: { children: React.ReactNode }) {
  const { role } = useAuth()
  if (role === 'super_admin') return <SuperAdminShell>{children}</SuperAdminShell>
  if (role === 'admin') return <AdminShell>{children}</AdminShell>
  if (role === 'support') return <SupportShell>{children}</SupportShell>
  return <PartnerShell>{children}</PartnerShell>
}
