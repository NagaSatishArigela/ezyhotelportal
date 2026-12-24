import { useState } from 'react'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { useDocumentSrc } from '@/lib/api/documents'

/**
 * Preview button + dialog for an uploaded file. KYC documents are not public:
 * they are fetched with the bearer token when the dialog opens and shown
 * through an object URL. Photos and local blob: previews use their URL as is.
 */
export function FilePreview({ src, name, isPdf = false, label = 'Preview' }: { src: string; name: string; isPdf?: boolean; label?: string }) {
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const doc = useDocumentSrc(src, open)
  const showPdf = isPdf || doc.type === 'application/pdf'
  return <>
    <button type="button" className="text-xs font-semibold text-primary-700 underline" onClick={() => { setFailed(false); setOpen(true) }} aria-label={`${label} ${name}`}>{label}</button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-3xl">
        <DialogTitle>{name}</DialogTitle>
        <DialogDescription>Preview of the uploaded file.</DialogDescription>
        {doc.loading ? <p role="status" className="mt-4 text-sm text-navy-500">Loading the document…</p>
          : doc.error ? <p role="alert" className="mt-4 text-sm text-error-700">This document could not be opened. You may not have access to it, or your session has ended.</p>
            : !doc.src ? null
              : showPdf ? <object data={doc.src} type="application/pdf" aria-label={name} className="w-full h-[65vh] mt-4"><p>PDF preview is unavailable in this browser.</p></object>
                : failed ? <p role="status">Preview could not be loaded. Try replacing the file.</p>
                  : <img src={doc.src} alt={name} className="mt-4 max-h-[65vh] w-full object-contain" onError={() => setFailed(true)} />}
      </DialogContent>
    </Dialog>
  </>
}
