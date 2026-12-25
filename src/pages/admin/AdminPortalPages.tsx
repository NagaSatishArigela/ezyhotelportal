import { cn } from '@/lib/utils'
import { AdminReviewsView } from './AdminReviewsView'
import { AdminPayoutsView } from './AdminPayoutsView'
import { AdminVerificationPage } from './AdminVerificationPage'

function AdminHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-primary-600">Admin portal</p>
        <h1 className="font-display text-2xl font-bold text-navy-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-navy-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

function DarkCard({ title, children, className }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-(--radius-lg) border border-border bg-white p-5 shadow-2', className)}>
      {title && <h2 className="mb-4 text-xs font-bold uppercase tracking-wider text-navy-500">{title}</h2>}
      {children}
    </section>
  )
}

/** Every property by status, with the same review dialog as the moderation queue. */
export function AdminPropertiesPage() {
  return (
    <AdminVerificationPage
      initialStatus="approved"
      title="Properties directory"
      subtitle="Every property on EzyHotels by status. Open one to see its details and documents."
    />
  )
}

/** Shown where the server has no admin endpoint yet, instead of sample numbers. */
function NotConnected({ what }: { what: string }) {
  return (
    <DarkCard>
      <p className="text-sm font-semibold text-navy-900">{what} isn't connected to live data yet.</p>
      <p className="mt-1 text-sm text-navy-500">
        This page will fill in once the server offers it. Nothing shown here is sample data.
      </p>
    </DarkCard>
  )
}

export function AdminPayoutsPage() {
  return (
    <div className="space-y-6">
      <AdminHeader title="Payouts · weekly settlement" subtitle="Batch review, holds, tax deductions, and release controls." />
      <AdminPayoutsView />
    </div>
  )
}

export function AdminReviewsPage() {
  return (
    <div className="space-y-6">
      <AdminHeader title="Review moderation queue" subtitle="Safety, policy, sentiment, and owner reply oversight." />
      <AdminReviewsView />
    </div>
  )
}

export function AdminUsersPage() {
  return (
    <div className="space-y-6">
      <AdminHeader title="Users directory" subtitle="Owner, guest, admin and support user lookup." />
      <NotConnected what="The users directory" />
    </div>
  )
}

export function AdminAnalyticsPage() {
  return (
    <div className="space-y-6">
      <AdminHeader title="Platform analytics" subtitle="Marketplace health, revenue, trust, and regional growth." />
      <NotConnected what="Platform analytics" />
    </div>
  )
}
