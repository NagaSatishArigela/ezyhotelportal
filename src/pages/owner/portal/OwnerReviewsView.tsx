import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Flag } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { useActiveProperty } from '@/hooks/useActiveProperty'
import { ownerReviewsApi, type ReviewListItem, type ReviewStatus } from '@/lib/api/ownerReviews'
import { apiErrorMessage } from '@/lib/api/ownerPath'
import { fmtDateIST } from '@/lib/ist'
import { cn } from '@/lib/utils'
import { NoPropertyNotice, PageHeader, Panel, StatusChip } from './owner-ui'

const PAGE_LIMIT = 20
const REPLY_MAX = 1000

const STATUS: Record<ReviewStatus, { label: string; tone: 'green' | 'amber' | 'red' | 'grey' }> = {
  pending: { label: 'Pending', tone: 'amber' },
  published: { label: 'Published', tone: 'green' },
  flagged: { label: 'Flagged', tone: 'red' },
  removed: { label: 'Removed', tone: 'grey' },
}

type Filter = 'open' | 'all'

/** A guest review the owner can still answer: published, no reply yet, reply window open. */
function needsReply(r: ReviewListItem): boolean {
  return r.status === 'published' && !r.ownerReply && !!r.replyWindowEnd && new Date(r.replyWindowEnd) > new Date()
}

function Stars({ score }: { score: number }) {
  const full = Math.round(score)
  return (
    <span role="img" aria-label={`${score.toFixed(1)} out of 5 stars`} className="tracking-[2px] text-[#92400E]">
      {'★'.repeat(full)}{'☆'.repeat(Math.max(0, 5 - full))}
    </span>
  )
}

function RatingSummary({ propertyId }: { propertyId: string }) {
  const { data } = useQuery({
    queryKey: ['owner-review-summary', propertyId],
    queryFn: () => ownerReviewsApi.summary(propertyId),
  })
  if (!data) return null
  const dims = data.dimensions
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <div>
        {data.meetsThreshold && data.ratingAvg !== null ? (
          <><span className="font-display text-[28px] font-bold text-navy-900">{data.ratingAvg.toFixed(1)}</span>{' '}
            <span className="text-lg text-[#92400E]" aria-hidden>★</span>{' '}</>
        ) : <span className="font-display text-[28px] font-bold text-navy-900">—</span>}
        <span className="text-sm text-navy-700">{data.ratingCount} review{data.ratingCount === 1 ? '' : 's'}</span>
        {!data.meetsThreshold && (
          <p className="text-xs text-navy-500">{Math.max(0, 5 - data.ratingCount)} more needed before guests see your average.</p>
        )}
      </div>
      {data.ratingCount > 0 && dims && (
        <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-navy-700">
          {([['Cleanliness', dims.cleanliness], ['Amenities', dims.amenities], ['Accuracy', dims.accuracy], ['Value', dims.value], ['Check-in', dims.checkin]] as const).map(([k, v]) => (
            <div key={k} className="flex gap-1"><dt>{k}</dt><dd className="font-semibold text-navy-900">{Number(v ?? 0).toFixed(1)}</dd></div>
          ))}
        </dl>
      )}
    </div>
  )
}

const flagSchema = z.object({ reason: z.string().max(500).optional() })

function FlagDialog({ review, onClose, propertyId }: { review: ReviewListItem; onClose: () => void; propertyId: string }) {
  const queryClient = useQueryClient()
  const form = useForm<{ reason?: string }>({ resolver: zodResolver(flagSchema) })
  const mutation = useMutation({
    mutationFn: (reason?: string) => ownerReviewsApi.flag(review.id, reason),
    onSuccess: () => {
      toast.success('Review sent to EzyHotels moderation.')
      queryClient.invalidateQueries({ queryKey: ['owner-reviews-list', propertyId] })
      onClose()
    },
    onError: (err) => {
      const msg = apiErrorMessage(err, '')
      toast.error(msg || 'Could not flag this review.')
    },
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Flag review</DialogTitle>
          <DialogDescription>EzyHotels checks flagged reviews. Flag only abuse, personal details or reviews from someone who didn't stay.</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => mutation.mutate(v.reason))} className="space-y-4">
          <label className="block text-sm font-semibold text-navy-700">
            Reason (optional)
            <Textarea className="mt-1.5" {...form.register('reason')} rows={3} maxLength={500} />
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="danger" loading={mutation.isPending}>Flag review</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ReviewCard({ review, propertyId, draft, onDraft }: {
  review: ReviewListItem
  propertyId: string
  draft: string
  onDraft: (text: string) => void
}) {
  const qc = useQueryClient()
  const [showFlag, setShowFlag] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const open = needsReply(review)
  const st = STATUS[review.status] ?? { label: review.status, tone: 'grey' as const }
  const fieldId = `reply-${review.id}`

  const post = useMutation({
    mutationFn: (reply: string) => ownerReviewsApi.reply(review.id, reply),
    onSuccess: () => {
      toast.success('Reply posted. Guests see it under the review.')
      onDraft('')
      qc.invalidateQueries({ queryKey: ['owner-reviews-list', propertyId] })
    },
    onError: (err) => setError(apiErrorMessage(err, 'Could not post the reply. Please try again.')),
  })

  const submit = () => {
    const text = draft.trim()
    if (!text) { setError('Write a reply first.'); return }
    if (text.length > REPLY_MAX) { setError(`Keep the reply under ${REPLY_MAX.toLocaleString('en-IN')} characters.`); return }
    setError(null)
    post.mutate(text)
  }

  return (
    <article data-testid="review-row" className="rounded-[14px] border border-border bg-white p-5 shadow-1">
      <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
        <b className="text-navy-900">{review.guestName ?? 'Guest'}</b>
        <Stars score={Number(review.displayScore ?? review.scoreOverall)} />
        <span className="text-[13px] text-navy-700">
          {review.submittedAt ? fmtDateIST(review.submittedAt) : ''}{review.bookingRef ? ` · ${review.bookingRef}` : ''}
        </span>
        <StatusChip tone={st.tone} className="ml-auto">{st.label}</StatusChip>
      </div>
      {review.reviewText && <p className="mt-2 text-[15px] text-navy-900">{review.reviewText}</p>}

      {review.ownerReply ? (
        <div className="mt-3 rounded-[10px] bg-navy-50 px-3 py-2.5 text-sm text-navy-800">
          <b>Your reply:</b> {review.ownerReply}
        </div>
      ) : open ? (
        <div className="mt-3 space-y-2">
          <label htmlFor={fieldId} className="block text-sm font-semibold text-navy-700">Reply to {review.guestName ?? 'the guest'}</label>
          <Textarea
            id={fieldId}
            value={draft}
            onChange={(e) => { onDraft(e.target.value); if (error) setError(null) }}
            rows={3}
            maxLength={REPLY_MAX}
            placeholder="Thank the guest, and say what you changed if there was a problem."
            aria-invalid={!!error}
            aria-describedby={error ? `${fieldId}-error` : undefined}
          />
          {review.replyWindowEnd && (
            <p className="text-xs text-navy-500">You can reply until {fmtDateIST(review.replyWindowEnd)}. Replies are public.</p>
          )}
          {error && <p id={`${fieldId}-error`} role="alert" className="text-xs text-error-700">{error}</p>}
          <Button data-testid="reply-btn" onClick={submit} loading={post.isPending} className="bg-[#C74800] hover:bg-primary-700">Post reply</Button>
        </div>
      ) : null}

      {review.status === 'published' && (
        <div className="mt-3">
          <Button data-testid="flag-btn" variant="ghost" size="sm" className="text-navy-600 hover:text-error-700" onClick={() => setShowFlag(true)}>
            <Flag size={14} aria-hidden /> Flag
          </Button>
        </div>
      )}
      {showFlag && <FlagDialog review={review} onClose={() => setShowFlag(false)} propertyId={propertyId} />}
    </article>
  )
}

export function OwnerReviewsView() {
  const { propertyId } = useActiveProperty()
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState<Filter>('open')
  // Reply drafts per review id survive filter and page changes.
  const [drafts, setDrafts] = useState<Record<string, string>>({})

  const { data, isLoading, isError } = useQuery({
    queryKey: ['owner-reviews-list', propertyId, page],
    queryFn: () => ownerReviewsApi.list(propertyId as string, page, PAGE_LIMIT),
    enabled: Boolean(propertyId),
  })

  if (!propertyId) return <NoPropertyNotice />

  const all = data?.items ?? []
  const openCount = all.filter(needsReply).length
  const shown = filter === 'open' ? all.filter(needsReply) : all
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_LIMIT)) : 1

  return (
    <div className="space-y-3">
      <Panel className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <RatingSummary propertyId={propertyId} />
        <div role="group" aria-label="Filter reviews" className="ml-auto flex gap-1.5">
          {([['open', `Needs a reply (${openCount})`], ['all', 'All reviews']] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={cn(
                'min-h-[36px] rounded-full border px-3.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
                filter === value ? 'border-navy-900 bg-navy-900 text-white' : 'border-navy-300 bg-white text-navy-800 hover:bg-navy-50',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </Panel>

      {isLoading ? <p className="text-sm text-navy-500" role="status">Loading reviews…</p>
        : isError ? <p className="text-sm text-error-700" role="alert">Could not load reviews. Refresh the page to try again.</p>
          : all.length === 0 ? (
            <Panel className="text-center text-sm text-navy-600">No reviews yet. Guests can review after they check out.</Panel>
          ) : shown.length === 0 ? (
            <Panel className="text-center font-semibold text-success-700">All reviews have a reply.</Panel>
          ) : shown.map((review) => (
            <ReviewCard
              key={review.id}
              review={review}
              propertyId={propertyId}
              draft={drafts[review.id] ?? ''}
              onDraft={(text) => setDrafts((d) => ({ ...d, [review.id]: text }))}
            />
          ))}

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span className="text-navy-600">Page {page} of {totalPages}</span>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
    </div>
  )
}

/** Route page. Owners and managers both answer reviews. */
export function OwnerReviewsPage() {
  return (
    <div className="space-y-5">
      <PageHeader title="Reviews" subtitle="Answer guests in public. A short, specific reply helps the next guest decide." />
      <OwnerReviewsView />
    </div>
  )
}
