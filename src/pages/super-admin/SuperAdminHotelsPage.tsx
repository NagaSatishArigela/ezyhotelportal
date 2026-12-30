import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { apiMessage } from '@/lib/api/hotelTeam'
import {
  DIRECTORY_KEY,
  PAGE_SIZE,
  directoryApi,
  type DirectoryHotel,
  type DirectorySort,
  type HotelCounts,
  type HotelGroup,
} from '@/lib/api/superAdminDirectory'
import { hotelStatus, shortDate } from '@/lib/directory-labels'
import { useDebounced } from '@/hooks/useListHelpers'
import { HotelTeamPage } from '@/pages/owner/HotelTeamPage'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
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
import { HotelCommissionEditor } from './HotelCommissionEditor'
import { HotelGstToggle } from './HotelGstToggle'

type Tab = HotelGroup | 'all'

const TABS: { key: Tab; label: string }[] = [
  { key: 'live', label: 'Live' },
  { key: 'review', label: 'Waiting for review' },
  { key: 'changes', label: 'Changes asked' },
  { key: 'drafts', label: 'Drafts' },
  { key: 'suspended', label: 'Suspended' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'all', label: 'All' },
]

const SORTS: { key: DirectorySort; label: string }[] = [
  { key: 'newest', label: 'Newest first' },
  { key: 'oldest', label: 'Oldest first' },
  { key: 'name', label: 'Name A to Z' },
]

const UNTITLED = 'Untitled property'

function hotelName(h: DirectoryHotel): string {
  return h.name?.trim() || UNTITLED
}

function place(h: DirectoryHotel): string {
  return [h.city, h.state].filter(Boolean).join(', ')
}

function ownerName(h: DirectoryHotel): string {
  return h.owner?.name?.trim() || h.owner?.email || 'Unknown owner'
}

function commissionText(h: DirectoryHotel): string {
  return h.commissionPct == null ? 'Platform rate' : `${h.commissionPct}% (own rate)`
}

function gstText(h: DirectoryHotel): string | null {
  if (h.gstRegistered === undefined) return null
  return h.gstRegistered ? 'GST registered' : 'Not registered'
}

type Pending = { kind: 'suspend' | 'restore'; hotel: DirectoryHotel }
type Editing = { kind: 'commission' | 'team'; hotel: DirectoryHotel }

export function SuperAdminHotelsPage() {
  const qc = useQueryClient()
  const [tab, setTab] = useState<Tab>('live')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<DirectorySort>('newest')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<DirectoryHotel | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const [editing, setEditing] = useState<Editing | null>(null)
  const search = useDebounced(q.trim())

  const params = { q: search, page, limit: PAGE_SIZE, sort, group: tab === 'all' ? undefined : tab }
  const list = useQuery({
    queryKey: [DIRECTORY_KEY, 'properties', params],
    queryFn: () => directoryApi.hotels(params),
    placeholderData: keepPreviousData,
  })
  const counts = list.data?.counts
  // An older server can't filter: show the plain list, without tabs that wouldn't work.
  const legacy = !!list.data?.legacy
  // The panel shows fresh values (commission, GST) after a change.
  const shown = open ? list.data?.items.find((h) => h.id === open.id) ?? open : null

  const suspend = useMutation({
    mutationFn: (p: Pending) => directoryApi.setHotelSuspended(p.hotel.id, p.kind === 'suspend'),
    onSuccess: (_r, p) => {
      void qc.invalidateQueries({ queryKey: [DIRECTORY_KEY] })
      toast.success(p.kind === 'suspend' ? `${hotelName(p.hotel)} is suspended` : `${hotelName(p.hotel)} is live again`)
      setPending(null)
      setOpen(null)
    },
    onError: (e) => toast.error(apiMessage(e)),
  })

  const actionsFor = (h: DirectoryHotel): RowAction[] => {
    const a: RowAction[] = [
      { label: 'View details', onSelect: () => setOpen(h) },
      { label: 'Set commission', onSelect: () => setEditing({ kind: 'commission', hotel: h }) },
    ]
    if (h.status === 'approved') a.push({ label: 'Manage team', onSelect: () => setEditing({ kind: 'team', hotel: h }) })
    if (h.status === 'approved') a.push({ label: 'Suspend hotel', danger: true, separated: true, onSelect: () => setPending({ kind: 'suspend', hotel: h }) })
    if (h.status === 'suspended') a.push({ label: 'Restore hotel', separated: true, onSelect: () => setPending({ kind: 'restore', hotel: h }) })
    return a
  }

  const columns: Column<DirectoryHotel>[] = [
    {
      key: 'hotel',
      header: 'Hotel',
      phone: 'title',
      className: 'max-w-[260px]',
      cell: (h) => <TwoLine title={hotelName(h)} muted={hotelName(h) === UNTITLED} subtitle={place(h) || 'No city yet'} />,
    },
    { key: 'status', header: 'Status', phone: 'subtitle', cell: (h) => <StatusBadge value={hotelStatus(h.status)} /> },
    {
      key: 'owner',
      header: 'Owner',
      className: 'max-w-[220px]',
      cell: (h) => <TwoLine title={ownerName(h)} subtitle={h.owner?.phone || h.owner?.email} />,
    },
    { key: 'commission', header: 'Commission', cell: (h) => <Chip tone={h.commissionPct == null ? 'grey' : 'amber'}>{commissionText(h)}</Chip> },
    {
      key: 'gst',
      header: 'GST',
      cell: (h) => {
        const t = gstText(h)
        return t ? <span className={h.gstRegistered ? 'text-navy-800' : 'text-navy-500'}>{t}</span> : <span className="text-navy-400">—</span>
      },
    },
    { key: 'added', header: 'Added', phone: 'hidden', cell: (h) => <span className="whitespace-nowrap text-navy-600">{shortDate(h.createdAt)}</span> },
  ]

  return (
    <div className="space-y-5" data-testid="super-admin-hotels-page">
      <ListHeader title="Hotels" subtitle="Every hotel on EzyHotels, from first draft to live." />
      {!legacy && (
      <ListTabs
        label="Hotel status"
        value={tab}
        onChange={(t) => {
          setTab(t)
          setPage(1)
        }}
        tabs={TABS.map((t) => ({ ...t, count: counts?.[t.key as HotelCounts] }))}
      />
      )}
      <Toolbar>
        <SearchBox
          label="Search directory"
          placeholder="Search by hotel name or city"
          value={q}
          onChange={(v) => {
            setQ(v)
            setPage(1)
          }}
        />
        {!legacy && <SortSelect value={sort} onChange={(s) => { setSort(s); setPage(1) }} options={SORTS} />}
      </Toolbar>
      <DataTable
        caption="Hotels"
        testId="hotels-table"
        columns={columns}
        rows={list.data?.items}
        rowKey={(h) => h.id}
        loading={list.isLoading}
        error={list.isError}
        onRetry={() => void list.refetch()}
        empty={
          q
            ? { title: 'No hotel matches that search', description: 'Try a hotel name or a city.' }
            : { title: `No hotels in ${TABS.find((t) => t.key === tab)?.label.toLowerCase()}` }
        }
        onOpen={setOpen}
        openLabel={(h) => `Open ${hotelName(h)}`}
        menu={(h) => <RowMenu label={`Actions for ${hotelName(h)}`} actions={actionsFor(h)} />}
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={list.data?.total ?? 0} onPage={setPage} />

      {shown && (
        <SidePanel
          open
          wide
          onOpenChange={(o) => !o && setOpen(null)}
          title={hotelName(shown)}
          subtitle={
            <span className="flex flex-wrap items-center gap-2">
              <StatusBadge value={hotelStatus(shown.status)} />
              {place(shown) && <span>{place(shown)}</span>}
            </span>
          }
        >
          <PanelSection title="Owner">
            <Facts
              items={[
                { label: 'Name', value: ownerName(shown) },
                { label: 'Phone', value: shown.owner?.phone || '—' },
                { label: 'Email', value: shown.owner?.email || '—' },
                { label: 'Added', value: shortDate(shown.createdAt) },
              ]}
            />
          </PanelSection>
          {['pending_review', 'escalated', 'needs_revision'].includes(shown.status) && (
            <PanelSection title="Application">
              <p className="mb-2 text-sm text-navy-600">
                {shown.status === 'needs_revision' ? 'The owner was asked for changes.' : 'This application is waiting for a review.'}
              </p>
              <Link to="/super-admin/verification" className="text-sm font-semibold text-primary-700 hover:underline">
                Open property approvals
              </Link>
            </PanelSection>
          )}
          <PanelSection title="Money">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-navy-800">Commission</p>
                  <p className="text-xs text-navy-500">{commissionText(shown)}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => setEditing({ kind: 'commission', hotel: shown })}>
                  Change
                </Button>
              </div>
              {shown.gstRegistered !== undefined && (
                <div className="text-sm">
                  <p className="mb-1 font-medium text-navy-800">GST registration</p>
                  <HotelGstToggle hotel={shown} />
                </div>
              )}
            </div>
          </PanelSection>
          {shown.status === 'approved' && (
            <PanelSection title="Team">
              <Button size="sm" variant="outline" onClick={() => setEditing({ kind: 'team', hotel: shown })}>
                Manage team
              </Button>
            </PanelSection>
          )}
          {(shown.status === 'approved' || shown.status === 'suspended') && (
            <PanelSection title="Availability">
              {shown.status === 'approved' ? (
                <Button size="sm" variant="danger" onClick={() => setPending({ kind: 'suspend', hotel: shown })}>
                  Suspend hotel
                </Button>
              ) : (
                <Button size="sm" variant="outline" onClick={() => setPending({ kind: 'restore', hotel: shown })}>
                  Restore hotel
                </Button>
              )}
            </PanelSection>
          )}
        </SidePanel>
      )}

      {editing?.kind === 'commission' && (
        <Dialog open onOpenChange={(o) => !o && setEditing(null)}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Commission for {hotelName(editing.hotel)}</DialogTitle>
            </DialogHeader>
            <HotelCommissionEditor hotel={editing.hotel} close={() => setEditing(null)} />
          </DialogContent>
        </Dialog>
      )}

      {editing?.kind === 'team' && (
        <SidePanel open wide onOpenChange={(o) => !o && setEditing(null)} title={`${hotelName(editing.hotel)} team`}>
          <HotelTeamPage key={editing.hotel.id} propertyId={editing.hotel.id} />
        </SidePanel>
      )}

      {pending && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setPending(null)}
          busy={suspend.isPending}
          onConfirm={() => suspend.mutate(pending)}
          danger={pending.kind === 'suspend'}
          title={pending.kind === 'suspend' ? `Suspend ${hotelName(pending.hotel)}?` : `Restore ${hotelName(pending.hotel)}?`}
          description={
            pending.kind === 'suspend'
              ? 'Guests can no longer find or book this hotel until you restore it. Its owner and team are not removed.'
              : 'The hotel goes live again and guests can book it.'
          }
          confirmLabel={pending.kind === 'suspend' ? 'Suspend hotel' : 'Restore hotel'}
        />
      )}
    </div>
  )
}
