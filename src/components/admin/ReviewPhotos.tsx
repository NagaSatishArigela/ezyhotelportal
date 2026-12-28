import { useEffect, useState } from 'react'
import { resolvePreviewUrl } from '@/lib/private-document'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'

interface Photo { id: string; category: string; url: string; isPrimary?: boolean }

const LABELS: Record<string, string> = {
  exterior: 'Exterior / entrance', room: 'Rooms', rooms: 'Rooms', reception: 'Reception', washroom: 'Washroom',
  common: 'Common areas', lobby: 'Lobby', other: 'Other',
}
const photoLabel = (category: string) => LABELS[category] ?? category.replace(/_/g, ' ')

/** One photo, resolved through the server when it is stored privately. */
function Thumb({ photo, onOpen }: { photo: Photo; onOpen: (url: string) => void }) {
  const [url, setUrl] = useState<string>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    resolvePreviewUrl(photo.url).then((u) => { if (active) setUrl(u) }).catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [photo.url])
  return (
    <figure className="m-0">
      <button
        type="button"
        onClick={() => url && onOpen(url)}
        disabled={!url}
        aria-label={`Open ${photoLabel(photo.category)} photo`}
        className="block aspect-[4/3] w-full overflow-hidden rounded-[10px] border border-border bg-navy-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
      >
        {failed ? (
          <span className="flex h-full items-center justify-center p-2 text-xs text-error-700">Photo could not load</span>
        ) : url ? (
          <img
            src={url}
            alt={`${photoLabel(photo.category)} photo`}
            loading="lazy"
            className="h-full w-full object-cover"
            onError={() => setFailed(true)}
            data-testid="review-photo"
          />
        ) : (
          <span className="flex h-full items-center justify-center text-xs text-navy-500">Loading…</span>
        )}
      </button>
      <figcaption className="mt-1 text-xs text-navy-600">
        {photoLabel(photo.category)}{photo.isPrimary ? ' · cover' : ''}
      </figcaption>
    </figure>
  )
}

/** The application's photos as pictures, for the reviewer. */
export function ReviewPhotos({ photos }: { photos: Photo[] }) {
  const [open, setOpen] = useState<{ url: string; label: string } | null>(null)
  if (photos.length === 0) return <p className="text-sm text-navy-500">No photos uploaded</p>
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" data-testid="review-photos">
        {photos.map((p) => (
          <Thumb key={p.id} photo={p} onOpen={(url) => setOpen({ url, label: photoLabel(p.category) })} />
        ))}
      </div>
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-w-3xl">
          <DialogTitle>{open?.label}</DialogTitle>
          <DialogDescription>Photo sent by the hotel.</DialogDescription>
          {open && <img src={open.url} alt={`${open.label} photo, large`} className="mt-4 max-h-[70vh] w-full object-contain" />}
        </DialogContent>
      </Dialog>
    </>
  )
}
