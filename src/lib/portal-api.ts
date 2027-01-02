/**
 * portal-api.ts — real backend API calls for the partner portal.
 * Uses the shared `api` axios instance which auto-attaches the Bearer token
 * from the auth store and routes through the Vite proxy → localhost:4000.
 */
import { api } from './api'
import { presignError, UploadError } from './upload-error'
import type { User, Role, OnboardingStatus, PartnerProperty } from '@/types'
import { mapPropertyStatus, type ServerPropertyStatus } from './property-status'
import { fetchMyProperties } from './api/me'
import { pickActiveProperty, resolvePartnerRole } from './partner-session'
import { usePropertyStore } from '@/store/property.store'

// ── Type helpers ────────────────────────────────────────────────────────────

type GlobalRole = 'USER' | 'ADMIN' | 'SUPER_ADMIN' | 'SUPPORT'
type PropertyStatus = ServerPropertyStatus

function mapRole(globalRole: GlobalRole): Role {
  if (globalRole === 'SUPER_ADMIN') return 'super_admin'
  if (globalRole === 'ADMIN') return 'admin'
  if (globalRole === 'SUPPORT') return 'support'
  return 'owner'
}

function buildInitials(name: string): string {
  return (
    name
      .split(' ')
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || name.slice(0, 2).toUpperCase()
  )
}

// ── Auth ─────────────────────────────────────────────────────────────────────

export interface PortalLoginResult {
  user: User
  token: string
  refreshToken: string
  /** Properties from GET /me/properties, or null when the server doesn't offer it yet. */
  properties: PartnerProperty[] | null
}

export interface PortalServerUser {
  id: string
  name: string | null
  phone: string
  /** Null for a guest who signed up on the website with a mobile number only. */
  email: string | null
  globalRole: GlobalRole
  status?: string
}

export interface PortalTokens {
  accessToken: string
  refreshToken: string
}

/**
 * Replaces the mock authApi.login().
 * 1. POST /auth/login       → tokens + server user
 * 2. GET  /me/properties    → every property the user owns or runs (owner / manager / staff)
 * 3. GET  /me/property-status (fallback for owners when step 2 is empty or unavailable)
 */
export async function portalLogin(email: string, password: string): Promise<PortalLoginResult> {
  // Step 1 — login
  const { data: loginData } = await api.post<{
    user: PortalServerUser
    tokens: PortalTokens & { tokenType: string; expiresIn: number }
  }>('/auth/login', { email, password })
  return portalSession(loginData.user, loginData.tokens)
}

/** Steps 2–3 of sign-in: turn a server user + tokens into the portal session. */
export async function portalSession(srv: PortalServerUser, tokens: PortalTokens): Promise<PortalLoginResult> {
  let role = mapRole(srv.globalRole)
  const name = srv.name ?? srv.email?.split('@')[0] ?? srv.phone

  let onboardingStatus: OnboardingStatus = 'approved' // default for admins
  let propertyId: string | undefined
  let properties: PartnerProperty[] | null = null

  if (role === 'owner') {
    // Step 2 — partner properties (owner, manager or staff on each)
    try {
      properties = await fetchMyProperties(tokens.accessToken)
    } catch (err) {
      console.error('[portalLogin] GET /me/properties failed, using /me/property-status:', err)
      properties = null
    }

    if (properties && properties.length > 0) {
      role = resolvePartnerRole(properties)
      const active = pickActiveProperty(properties, usePropertyStore.getState().activePropertyId)
      if (active) {
        propertyId = active.id
        onboardingStatus = mapPropertyStatus(active.status)
      }
    } else {
      // Step 3 — legacy single-property owner check
      try {
        const { data: propData } = await api.get<{
          id: string | null
          status: PropertyStatus
          draftStep: number | null
        }>('/me/property-status', {
          headers: { Authorization: `Bearer ${tokens.accessToken}` },
        })
        onboardingStatus = mapPropertyStatus(propData.status)
        if (propData.id) propertyId = propData.id
      } catch (err) {
        // Re-throw: silently defaulting would route an approved owner to the
        // onboarding wizard on any transient network error. Let the login
        // form's onError handler show a toast so the user can retry.
        console.error('[portalLogin] GET /me/property-status failed:', err)
        throw new Error('Unable to load your account status. Please try logging in again.')
      }
    }
  }

  const user: User = {
    id: srv.id,
    name,
    email: srv.email ?? '',
    phone: srv.phone,
    role,
    avatarInitials: buildInitials(name),
    onboardingStatus,
    onboardingStep: onboardingStatus === 'in_progress' ? 1 : undefined,
    propertyId,
  }

  return { user, token: tokens.accessToken, refreshToken: tokens.refreshToken, properties }
}

// ── Owner onboarding ──────────────────────────────────────────────────────────

/** Create a new property draft. Returns the propertyId. */
export async function createPropertyDraft(): Promise<string> {
  const { data } = await api.post<{ propertyId: string }>('/properties/draft')
  return data.propertyId
}

/** Save one step of the onboarding wizard. */
export async function saveOnboardingStep(
  propertyId: string,
  step: number,
  data: Record<string, unknown>
): Promise<void> {
  await api.patch(`/properties/${propertyId}/step/${step}`, data)
}

/** Submit the completed onboarding draft for admin review. */
export async function submitOnboarding(propertyId: string): Promise<{
  propertyId: string
  status: string
  submissionRef: string
  submittedAt: string
}> {
  const { data } = await api.post(`/properties/${propertyId}/submit`)
  return data
}

/** One reviewer-flagged item the owner must fix (admin-authored). */
export interface RevisionItem {
  field: string
  reason: string
}

/** One revision round recorded by the server (newest last). */
export interface RevisionNote {
  adminId?: string
  timestamp?: string
  items: RevisionItem[]
}

/** Get the current status of a property (for the status page / Step 7 review). */
export async function getPropertyStatus(propertyId: string): Promise<{
  status: string
  submissionRef: string | null
  submittedAt: string | null
  revisionCount: number
  revisionNotes: RevisionNote[]
  timeline: { label: string; status: 'done' | 'current' | 'pending'; at: string | null }[]
}> {
  const { data } = await api.get(`/properties/${propertyId}/status`)
  return data
}

/**
 * Pull the latest round of reviewer-flagged items out of the raw revisionNotes
 * blob (server stores an append-only array of { adminId, timestamp, items }).
 * Defensive: the field is typed loosely server-side (`unknown`).
 */
export function latestRevisionItems(revisionNotes: unknown): RevisionItem[] {
  if (!Array.isArray(revisionNotes) || revisionNotes.length === 0) return []
  const last = revisionNotes[revisionNotes.length - 1] as { items?: unknown }
  if (!last || !Array.isArray(last.items)) return []
  return last.items.filter(
    (i): i is RevisionItem =>
      !!i &&
      typeof (i as RevisionItem).field === 'string' &&
      typeof (i as RevisionItem).reason === 'string'
  )
}

export interface DraftCompliance {
  accountType?: string
  legalBusinessName: string
  gstinMasked: string | null
  panMasked: string
  bankAccountNumberMasked: string
  ifsc: string
  accountHolderName: string
  documents: { type: string; status: string; expiresAt: string | null }[]
}
export interface PropertyDraft {
  propertyId: string
  status: string
  draftStep: number | null
  draftData: Record<string, unknown>
  compliance: DraftCompliance | null
}
/** Get saved application data; compliance values remain masked. */
export async function getPropertyDraft(propertyId: string): Promise<PropertyDraft> {
  const { data } = await api.get(`/properties/${propertyId}/draft`)
  return data
}

// ── Thin wrappers kept for backward compat with ownerApi mock call sites ─────

/** Real branch lookup through Razorpay's public IFSC directory. */
export async function verifyIFSC(
  ifsc: string
): Promise<{ bank: string; branch: string; city: string }> {
  const code = ifsc.trim().toUpperCase()
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(code)) throw new Error('Enter a valid 11-character IFSC code.')
  const unavailable = 'IFSC lookup is unavailable. Try again or enter the bank name manually.'
  const response = await fetch(`https://ifsc.razorpay.com/${code}`, {
    signal: AbortSignal.timeout(10000), credentials: 'omit',
  }).catch(() => { throw new Error(unavailable) })
  if (response.status === 404) throw new Error('IFSC not found. Check the code with your bank.')
  if (!response.ok) throw new Error(unavailable)
  const data = await response.json().catch(() => { throw new Error(unavailable) })
  if (typeof data?.BANK !== 'string' || !data.BANK || typeof data.BRANCH !== 'string' || typeof data.CITY !== 'string') throw new Error(unavailable)
  return { bank: data.BANK, branch: data.BRANCH, city: data.CITY }
}

/** Penny drop — kept as mock until a real banking API is configured. */
export async function pennyDrop(): Promise<{ success: boolean; amount: number; message: string }> {
  await new Promise((r) => setTimeout(r, 2000))
  return { success: true, amount: 1, message: '₹1 credited successfully. Account verified.' }
}

/** Upload a hotel image or verification document directly to S3/R2. */
export async function uploadFile(
  file: File,
  propertyId: string,
  kind: 'photo' | 'document'
): Promise<{ url: string; key: string }> {
  const { data } = await api
    .post<{ uploadUrl: string; url: string; key: string }>('/uploads/presign', {
      propertyId,
      kind,
      fileName: file.name,
      contentType: file.type,
      size: file.size,
    })
    .catch((error: unknown) => {
      throw presignError(error)
    })

  const validUrl = (value: unknown) => {
    if (typeof value !== 'string') return false
    try {
      return ['http:', 'https:'].includes(new URL(value).protocol)
    } catch {
      return false
    }
  }
  if (
    !validUrl(data?.uploadUrl) ||
    !validUrl(data?.url) ||
    typeof data?.key !== 'string' ||
    !data.key
  ) {
    throw new UploadError(
      'The upload service returned an invalid upload URL. Please try again or contact support.'
    )
  }
  const uploadResponse = await fetch(data.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
  }).catch(() => {
    throw new UploadError(
      'Could not send the file to storage. Check your connection; storage access may need administrator attention.'
    )
  })
  if (!uploadResponse.ok)
    throw new UploadError(
      `Storage rejected the upload (HTTP ${uploadResponse.status}). Please try again or contact support.`
    )
  return { url: data.url, key: data.key }
}

/** Pincode lookup — kept as mock until a real pincode provider is configured. */
export async function verifyPincode(pincode: string): Promise<{ city: string; state: string }> {
  const MOCK: Record<string, { city: string; state: string }> = {
    '110001': { city: 'New Delhi', state: 'Delhi' },
    '400001': { city: 'Mumbai', state: 'Maharashtra' },
    '400050': { city: 'Mumbai', state: 'Maharashtra' },
    '560001': { city: 'Bengaluru', state: 'Karnataka' },
    '600001': { city: 'Chennai', state: 'Tamil Nadu' },
    '500001': { city: 'Hyderabad', state: 'Telangana' },
    '700001': { city: 'Kolkata', state: 'West Bengal' },
    '411001': { city: 'Pune', state: 'Maharashtra' },
    '380001': { city: 'Ahmedabad', state: 'Gujarat' },
    '302001': { city: 'Jaipur', state: 'Rajasthan' },
  }
  await new Promise((r) => setTimeout(r, 400))
  return MOCK[pincode] ?? { city: '', state: '' }
}
