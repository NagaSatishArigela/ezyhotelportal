import { useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { apiMessage } from '@/lib/api/hotelTeam'
import {
  DIRECTORY_KEY,
  PAGE_SIZE,
  directoryApi,
  type AccountStatus,
  type DirectoryOwner,
  type DirectorySort,
  type OwnerCounts,
} from '@/lib/api/superAdminDirectory'
import { accountStatus, hotelStatus, initials, shortDate, timeAgo } from '@/lib/directory-labels'
import { useDebounced } from '@/hooks/useListHelpers'
import { Button } from '@/components/ui/button'
import {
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

type Tab = 'all' | 'active' | 'suspended'

const TABS: { key: Tab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'suspended', label: 'Suspended' },
]

const SORTS: { key: DirectorySort; label: string }[] = [
  { key: 'newest', label: 'Newest first' },
  { key: 'oldest', label: 'Oldest first' },
  { key: 'name', label: 'Name A to Z' },
]

function ownerName(o: DirectoryOwner): string {
  return o.name?.trim() || 'No name'
}

function hotelsLine(o: DirectoryOwner): string {
  if (!o.hotels.length) return 'No hotels listed'
  if (o.hotels.length === 1) return o.hotels[0].name?.trim() || 'Untitled property'
  return `${o.hotels.length} hotels`
}

type Pending = { owner: DirectoryOwner; status: AccountStatus }

export function SuperAdminOwnersPage() {
  const qc = useQueryClient()
  const [tab, setTab] = useState<Tab>('all')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<DirectorySort>('newest')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<DirectoryOwner | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const search = useDebounced(q.trim())

  const params = { q: search, page, limit: PAGE_SIZE, sort, status: tab === 'all' ? undefined : (tab as AccountStatus) }
  const list = useQuery({
    queryKey: [DIRECTORY_KEY, 'owners', params],
    queryFn: () => directoryApi.owners(params),
    placeholderData: keepPreviousData,
  })
  const counts = list.data?.counts
  // An older server can't filter: show the plain list, without tabs that wouldn't work.
  const legacy = !!list.data?.legacy

  const save = useMutation({
    // Owners are always plain users to the platform; only the account status changes here.
    mutationFn: (p: Pending) => directoryApi.updateUser(p.owner.id, { status: p.status }),
    onSuccess: (_r, p) => {
      void qc.invalidateQueries({ queryKey: [DIRECTORY_KEY] })
      toast.success(p.status === 'suspended' ? `${ownerName(p.owner)} is suspended` : `${ownerName(p.owner)} can sign in again`)
      setPending(null)
      setOpen(null)
    },
    onError: (e) => toast.error(apiMessage(e)),
  })

  const actionsFor = (o: DirectoryOwner): RowAction[] => [
    { label: 'View details', onSelect: () => setOpen(o) },
    o.status === 'suspended'
      ? { label: 'Restore account', separated: true, onSelect: () => setPending({ owner: o, status: 'active' }) }
      : { label: 'Suspend account', danger: true, separated: true, onSelect: () => setPending({ owner: o, status: 'suspended' }) },
  ]

  const columns: Column<DirectoryOwner>[] = [
    {
      key: 'owner',
      header: 'Owner',
      phone: 'title',
      cell: (o) => <TwoLine avatar={initials(o.name, o.email)} title={ownerName(o)} muted={!o.name?.trim()} subtitle={o.email} />,
    },
    { key: 'status', header: 'Status', phone: 'subtitle', cell: (o) => <StatusBadge value={accountStatus(o.status)} /> },
    { key: 'phone', header: 'Phone', cell: (o) => <span className="font-mono text-xs text-navy-600">{o.phone || '—'}</span> },
    {
      key: 'hotels',
      header: 'Hotels',
      className: 'max-w-[240px]',
      cell: (o) => (
        <div className="min-w-0" title={o.hotels.map((h) => h.name).join(', ')}>
          <p className="truncate font-medium text-navy-800">{hotelsLine(o)}</p>
          <p className="text-xs text-navy-500">{o.liveHotels} live</p>
        </div>
      ),
    },
    { key: 'joined', header: 'Joined', cell: (o) => <span className="whitespace-nowrap text-navy-600">{shortDate(o.createdAt)}</span> },
    { key: 'active', header: 'Last active', phone: 'hidden', cell: (o) => <span className="whitespace-nowrap text-navy-600">{timeAgo(o.lastActiveAt)}</span> },
  ]

  return (
    <div className="space-y-5" data-testid="super-admin-owners-page">
      <ListHeader title="Owners" subtitle="Hotel owners and applicants, with every hotel they run." />
      {!legacy && (
      <ListTabs
        label="Owner status"
        value={tab}
        onChange={(t) => {
          setTab(t)
          setPage(1)
        }}
        tabs={TABS.map((t) => ({ ...t, count: counts?.[t.key as OwnerCounts] }))}
      />
      )}
      <Toolbar>
        <SearchBox
          label="Search owners"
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
        caption="Owners"
        testId="owners-table"
        columns={columns}
        rows={list.data?.items}
        rowKey={(o) => o.id}
        loading={list.isLoading}
        error={list.isError}
        onRetry={() => void list.refetch()}
        empty={q ? { title: 'No owner matches that search' } : { title: 'No owners here yet' }}
        onOpen={setOpen}
        openLabel={(o) => `Open ${ownerName(o)}`}
        menu={(o) => <RowMenu label={`Actions for ${ownerName(o)}`} actions={actionsFor(o)} />}
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={list.data?.total ?? 0} onPage={setPage} />

      {open && (
        <SidePanel
          open
          onOpenChange={(o) => !o && setOpen(null)}
          title={ownerName(open)}
          subtitle={<StatusBadge value={accountStatus(open.status)} />}
        >
          <PanelSection title="Contact">
            <Facts
              items={[
                { label: 'Email', value: open.email },
                { label: 'Phone', value: open.phone || '—' },
                { label: 'Joined', value: shortDate(open.createdAt) },
                { label: 'Last active', value: timeAgo(open.lastActiveAt) },
              ]}
            />
          </PanelSection>
          <PanelSection title={`Hotels (${open.hotels.length})`}>
            {open.hotels.length ? (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {open.hotels.map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <TwoLine title={h.name?.trim() || 'Untitled property'} muted={!h.name?.trim()} subtitle={h.city ?? undefined} />
                    <StatusBadge value={hotelStatus(h.status)} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-navy-500">No hotels yet.</p>
            )}
          </PanelSection>
          <PanelSection title="Account">
            {open.status === 'suspended' ? (
              <Button size="sm" variant="outline" onClick={() => setPending({ owner: open, status: 'active' })}>
                Restore account
              </Button>
            ) : (
              <Button size="sm" variant="danger" onClick={() => setPending({ owner: open, status: 'suspended' })}>
                Suspend account
              </Button>
            )}
          </PanelSection>
        </SidePanel>
      )}

      {pending && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setPending(null)}
          busy={save.isPending}
          onConfirm={() => save.mutate(pending)}
          danger={pending.status === 'suspended'}
          title={pending.status === 'suspended' ? `Suspend ${ownerName(pending.owner)}?` : `Restore ${ownerName(pending.owner)}?`}
          description={
            pending.status === 'suspended'
              ? `${ownerName(pending.owner)} is signed out everywhere and can't sign in until you restore the account. Their hotels stay as they are; suspend a hotel from Hotels.`
              : `${ownerName(pending.owner)} can sign in again.`
          }
          confirmLabel={pending.status === 'suspended' ? 'Suspend account' : 'Restore account'}
        />
      )}
    </div>
  )
}
