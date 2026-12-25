import { useEffect, useState } from 'react'
import { api } from '../api'
import { useAuthStore } from '@/store/auth.store'
import { usePropertyStore } from '@/store/property.store'

/** Admin, support and super admin review KYC for every property. */
function isStaffViewer(): boolean {
  const role = useAuthStore.getState().user?.role
  return role === 'admin' || role === 'super_admin' || role === 'support'
}

/**
 * KYC documents are no longer public (M11 security fix): the server answers
 * `GET /uploads/documents/:propertyId/:file` only with a bearer token from the
 * property's owner/manager or an admin. Photos stay public at
 * `/uploads/photos/...` and keep plain URLs.
 */
const DOCUMENT_SEGMENT = '/uploads/documents/'

export function isProtectedDocumentUrl(url: string | null | undefined): boolean {
  if (!url || url.startsWith('blob:') || url.startsWith('data:')) return false
  try {
    return new URL(url, 'http://placeholder.local').pathname.includes(DOCUMENT_SEGMENT)
  } catch {
    return false
  }
}

/**
 * The API path for a stored document URL. Only the `/uploads/documents/…`
 * part is kept and sent through the API client, so the bearer token only ever
 * goes to our own API base URL — never to whatever host a stored URL names.
 */
export function documentApiPath(url: string): string {
  const parsed = new URL(url, 'http://placeholder.local')
  const idx = parsed.pathname.indexOf(DOCUMENT_SEGMENT)
  if (idx < 0) throw new Error('Not a document URL')
  return parsed.pathname.slice(idx) + parsed.search
}

/** Fetch a protected document with the logged-in user's token, as a Blob. */
export async function fetchDocumentBlob(url: string): Promise<Blob> {
  const res = await api.get<Blob>(documentApiPath(url), { responseType: 'blob', timeout: 30_000 })
  return res.data
}

export interface DocumentSrc {
  /** URL to put in img/object/window.open: an object URL for protected documents, else the input. */
  src: string | undefined
  loading: boolean
  error: boolean
  /** MIME type of the fetched blob, when known. */
  type: string | undefined
}

/**
 * Resolve a file URL for display. Protected documents are fetched with the
 * API client and shown through an object URL (revoked on change/unmount);
 * anything else (photos, local blob: previews) passes through unchanged.
 */
export function useDocumentSrc(url: string | undefined, enabled = true): DocumentSrc {
  // KYC documents are owner/admin only: a manager or staff member never fetches one.
  const blocked = usePropertyStore((st) => {
    const active = st.properties.find((p) => p.id === st.activePropertyId)
    return !!active && active.role !== 'OWNER'
  }) && !isStaffViewer()
  const isProtected = isProtectedDocumentUrl(url)
  const [state, setState] = useState<{ src?: string; type?: string; loading: boolean; error: boolean }>({ loading: false, error: false })

  useEffect(() => {
    if (!url || !isProtected || !enabled || blocked) {
      setState({ loading: false, error: false })
      return
    }
    let cancelled = false
    let objectUrl: string | undefined
    setState({ loading: true, error: false })
    fetchDocumentBlob(url)
      .then((blob) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setState({ src: objectUrl, type: blob.type || undefined, loading: false, error: false })
      })
      .catch(() => {
        if (!cancelled) setState({ loading: false, error: true })
      })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [url, isProtected, enabled, blocked])

  if (!isProtected) return { src: url, loading: false, error: false, type: undefined }
  if (blocked) return { src: undefined, loading: false, error: true, type: undefined }
  return { src: state.src, loading: state.loading, error: state.error, type: state.type }
}
