import { useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuthStore } from '@/store/auth.store'
import { apiMessage } from '@/lib/api/hotelTeam'
import {
  DIRECTORY_KEY,
  PAGE_SIZE,
  directoryApi,
  type AccountStatus,
  type DirectorySort,
  type DirectoryUser,
  type PlatformRole,
  type UserCounts,
  type UserType,
} from '@/lib/api/superAdminDirectory'
import {
  accountStatus,
  hotelRole,
  hotelStatus,
  hotelsSummary,
  initials,
  personType,
  platformRole,
  shortDate,
  timeAgo,
} from '@/lib/directory-labels'
import { useDebounced } from '@/hooks/useListHelpers'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import {
  Chip,
  ConfirmDialog,
  DataTable,
  Facts,
  ListHeader,
  ListTabs,
  Pagination,
  PanelSection,
  RowMenu,
  SearchBox,
  SidePanel,
  SortSelect,
  StatusBadge,
  Toolbar,
  TwoLine,
  type Column,
  type RowAction,
} from '@/components/shared/list/DataList'

type Tab = 'all' | UserType | 'suspended' | 'deleted'

const TABS: { key: Tab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'owners', label: 'Owners' },
  { key: 'hotel_staff', label: 'Hotel staff' },
  { key: 'guests', label: 'Guests' },
  { key: 'platform', label: 'Platform staff' },
  { key: 'suspended', label: 'Suspended' },
  { key: 'deleted', label: 'Removed' },
]

const SORTS: { key: DirectorySort; label: string }[] = [
  { key: 'newest', label: 'Newest first' },
  { key: 'oldest', label: 'Oldest first' },
  { key: 'name', label: 'Name A to Z' },
]

const PLATFORM_ROLES: PlatformRole[] = ['USER', 'SUPPORT', 'ADMIN', 'SUPER_ADMIN']

type Pending =
  | { kind: 'status'; user: DirectoryUser; status: AccountStatus }
  | { kind: 'role'; user: DirectoryUser; role: PlatformRole }

function displayName(u: DirectoryUser): string {
  return u.name?.trim() || 'No name'
}

function tabParams(tab: Tab): { type?: UserType; status?: AccountStatus } {
  if (tab === 'suspended' || tab === 'deleted') return { status: tab }
  if (tab === 'all') return {}
  return { type: tab }
}

/** "Sea View Inn" or "Owner of 3 hotels", with every hotel's name on hover. */
function HotelsCell({ user }: { user: DirectoryUser }) {
  const summary = hotelsSummary(user)
  if (!summary) return <span className="text-navy-400">—</span>
  const names = user.hotels?.map((h) => `${h.propertyName} (${hotelRole(h.role)})`).join(', ')
  const one = user.hotels?.length === 1 ? user.hotels[0] : null
  return (
    <div className="min-w-0" title={names}>
      <p className="truncate font-medium text-navy-800">{summary}</p>
      {one && <p className="truncate text-xs text-navy-500">{hotelRole(one.role)}{one.city ? ` · ${one.city}` : ''}</p>}
    </div>
  )
}

export function SuperAdminUsersPage() {
  const currentId = useAuthStore((s) => s.user?.id)
  const qc = useQueryClient()
  const [tab, setTab] = useState<Tab>('all')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<DirectorySort>('newest')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<DirectoryUser | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const search = useDebounced(q.trim())

  const params = { q: search, page, limit: PAGE_SIZE, sort, ...tabParams(tab) }
  const list = useQuery({
    queryKey: [DIRECTORY_KEY, 'users', params],
    queryFn: () => directoryApi.users(params),
    placeholderData: keepPreviousData,
  })
  const counts = list.data?.counts
  // An older server can't filter: show the plain list, without tabs that wouldn't work.
  const legacy = !!list.data?.legacy

  const save = useMutation({
    mutationFn: (p: Pending) =>
      directoryApi.updateUser(p.user.id, {
        globalRole: (p.kind === 'role' ? p.role : p.user.globalRole) as PlatformRole,
        status: (p.kind === 'status' ? p.status : p.user.status) as AccountStatus,
      }),
    onSuccess: (_r, p) => {
      void qc.invalidateQueries({ queryKey: [DIRECTORY_KEY] })
      toast.success(
        p.kind === 'role'
          ? `${displayName(p.user)} now has ${platformRole(p.role).toLowerCase()}`
          : `${displayName(p.user)} is ${accountStatus(p.status).label.toLowerCase()}`,
      )
      setPending(null)
      setOpen(null)
    },
    onError: (e) => toast.error(apiMessage(e)),
  })

  const actionsFor = (u: DirectoryUser): RowAction[] => {
    const self = u.id === currentId
    const actions: RowAction[] = [{ label: 'View details', onSelect: () => setOpen(u) }]
    if (self) return actions
    if (u.status === 'active') actions.push({ label: 'Suspend account', onSelect: () => setPending({ kind: 'status', user: u, status: 'suspended' }), separated: true })
    else actions.push({ label: 'Restore account', onSelect: () => setPending({ kind: 'status', user: u, status: 'active' }), separated: true })
    if (u.status !== 'deleted') actions.push({ label: 'Remove account', danger: true, onSelect: () => setPending({ kind: 'status', user: u, status: 'deleted' }) })
    return actions
  }

  const columns: Column<DirectoryUser>[] = [
    {
      key: 'person',
      header: 'Person',
      phone: 'title',
      cell: (u) => <TwoLine avatar={initials(u.name, u.email ?? u.phone)} title={displayName(u)} muted={!u.name?.trim()} subtitle={u.email ?? u.phone} />,
    },
    { key: 'type', header: 'Type', phone: 'subtitle', cell: (u) => <Chip tone={personType(u).tone}>{personType(u).label}</Chip> },
    { key: 'phone', header: 'Phone', cell: (u) => <span className="font-mono text-xs text-navy-600">{u.phone || '—'}</span> },
    { key: 'hotels', header: 'Hotels', className: 'max-w-[220px]', cell: (u) => <HotelsCell user={u} /> },
    { key: 'joined', header: 'Joined', cell: (u) => <span className="whitespace-nowrap text-navy-600">{shortDate(u.createdAt)}</span> },
    {
      key: 'active',
      header: 'Last active',
      phone: 'hidden',
      cell: (u) => <span className="whitespace-nowrap text-navy-600">{u.lastActiveAt === undefined ? '—' : timeAgo(u.lastActiveAt)}</span>,
    },
    { key: 'status', header: 'Status', cell: (u) => <StatusBadge value={accountStatus(u.status)} /> },
  ]

  return (
    <div className="space-y-5" data-testid="super-admin-users-page">
      <ListHeader title="All users" subtitle="Everyone with an EzyHotels account: owners, hotel staff, guests and platform staff." />
      {!legacy && (
      <ListTabs
        label="User type"
        value={tab}
        onChange={(t) => {
          setTab(t)
          setPage(1)
        }}
        tabs={TABS.map((t) => ({ ...t, count: counts?.[t.key as UserCounts] }))}
      />
      )}
      <Toolbar>
        <SearchBox
          label="Search directory"
          placeholder="Search by name, email or phone"
          value={q}
          onChange={(v) => {
            setQ(v)
            setPage(1)
          }}
        />
        {!legacy && <SortSelect value={sort} onChange={(s) => { setSort(s); setPage(1) }} options={SORTS} />}
      </Toolbar>
      <DataTable
        caption="Users"
        testId="users-table"
        columns={columns}
        rows={list.data?.items}
        rowKey={(u) => u.id}
        loading={list.isLoading}
        error={list.isError}
        onRetry={() => void list.refetch()}
        empty={q ? { title: 'No one matches that search', description: 'Try a name, email or phone number.' } : { title: 'No one here yet' }}
        onOpen={setOpen}
        openLabel={(u) => `Open ${displayName(u)}`}
        menu={(u) => <RowMenu label={`Actions for ${displayName(u)}`} actions={actionsFor(u)} />}
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={list.data?.total ?? 0} onPage={setPage} />

      {open && (
        <UserPanel
          user={open}
          self={open.id === currentId}
          onClose={() => setOpen(null)}
          onRole={(role) => setPending({ kind: 'role', user: open, role })}
          actions={actionsFor(open).filter((a) => a.label !== 'View details')}
        />
      )}

      {pending && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setPending(null)}
          busy={save.isPending}
          onConfirm={() => save.mutate(pending)}
          {...confirmCopy(pending)}
        />
      )}
    </div>
  )
}

function confirmCopy(p: Pending): { title: string; description: string; confirmLabel: string; danger?: boolean } {
  const who = displayName(p.user)
  if (p.kind === 'role')
    return {
      title: `Change ${who}'s platform access?`,
      description:
        p.role === 'USER'
          ? `${who} loses platform access and is signed out everywhere. Hotel roles stay as they are.`
          : `${who} gets ${platformRole(p.role).toLowerCase()} access across all hotels and is signed out, so the change takes effect at the next sign-in.`,
      confirmLabel: 'Change access',
    }
  if (p.status === 'suspended')
    return {
      title: `Suspend ${who}?`,
      description: `${who} is signed out everywhere and can't sign in until you restore the account.`,
      confirmLabel: 'Suspend account',
      danger: true,
    }
  if (p.status === 'deleted')
    return {
      title: `Remove ${who}?`,
      description: `${who} is signed out and the account is marked removed. You can restore it later from the Removed tab.`,
      confirmLabel: 'Remove account',
      danger: true,
    }
  return { title: `Restore ${who}?`, description: `${who} can sign in again.`, confirmLabel: 'Restore account' }
}

function UserPanel({
  user,
  self,
  onClose,
  onRole,
  actions,
}: {
  user: DirectoryUser
  self: boolean
  onClose: () => void
  onRole: (role: PlatformRole) => void
  actions: RowAction[]
}) {
  const [role, setRole] = useState<PlatformRole>(user.globalRole as PlatformRole)
  const type = personType(user)
  return (
    <SidePanel
      open
      onOpenChange={(o) => !o && onClose()}
      title={displayName(user)}
      subtitle={
        <span className="flex flex-wrap items-center gap-2">
          <Chip tone={type.tone}>{type.label}</Chip>
          <StatusBadge value={accountStatus(user.status)} />
        </span>
      }
    >
      <PanelSection title="Contact">
        <Facts
          items={[
            { label: 'Email', value: user.email || 'Not given' },
            { label: 'Phone', value: user.phone || '—' },
            { label: 'Joined', value: shortDate(user.createdAt) },
            { label: 'Last active', value: user.lastActiveAt === undefined ? '—' : timeAgo(user.lastActiveAt) },
          ]}
        />
      </PanelSection>

      <PanelSection title="Hotels">
        {user.hotels?.length ? (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {user.hotels.map((h) => (
              <li key={h.propertyId} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <TwoLine title={h.propertyName} subtitle={[hotelRole(h.role), h.city].filter(Boolean).join(' · ')} />
                <StatusBadge value={hotelStatus(h.propertyStatus)} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-navy-500">{hotelsSummary(user) ?? 'Not linked to any hotel.'}</p>
        )}
      </PanelSection>

      <PanelSection title="Platform access">
        {self ? (
          <p className="text-sm text-navy-500">You can't change your own access.</p>
        ) : (
          <div className="space-y-2">
            <p className="text-sm text-navy-600">Platform access works across all hotels. Hotel staff should stay at no platform access.</p>
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-56">
                <Select aria-label="Platform role" value={role} onChange={(e) => setRole(e.target.value as PlatformRole)}>
                  {PLATFORM_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {platformRole(r)}
                    </option>
                  ))}
                </Select>
              </div>
              <Button size="sm" disabled={role === user.globalRole} onClick={() => onRole(role)}>
                Change access
              </Button>
            </div>
          </div>
        )}
      </PanelSection>

      {actions.length > 0 && (
        <PanelSection title="Account">
          <div className="flex flex-wrap gap-2">
            {actions.map((a) => (
              <Button key={a.label} size="sm" variant={a.danger ? 'danger' : 'outline'} onClick={a.onSelect}>
                {a.label}
              </Button>
            ))}
          </div>
        </PanelSection>
      )}
    </SidePanel>
  )
}
