import { api } from '../api'
import type { PartnerProperty } from '@/types'

export type TeamRole = 'MANAGER' | 'STAFF'
export type TeamMemberRole = 'OWNER' | 'MANAGER' | 'STAFF'
export type TeamInviteStatus = 'pending' | 'accepted' | 'revoked' | 'expired'

export interface TeamMember {
  userId: string
  name: string | null
  phone: string
  email: string | null
  role: TeamMemberRole
  joinedAt: string
}

export interface TeamInvite {
  id: string
  name: string
  phone: string
  email: string | null
  role: TeamRole
  status: TeamInviteStatus
  expiresAt: string
  createdAt: string
}

export interface TeamList {
  members: TeamMember[]
  invites: TeamInvite[]
}

export interface CreateInviteBody {
  name: string
  /** 10 digits */
  phone: string
  email?: string
  role: TeamRole
}

export interface CreateInviteResult {
  invite: TeamInvite
  /** 8-character one-time code. The server stores only a hash: it is shown once. */
  code: string
}

export const ownerTeamApi = {
  list(propertyId: string): Promise<TeamList> {
    return api.get<TeamList>(`/owner/properties/${propertyId}/team`).then((r) => ({
      members: Array.isArray(r.data?.members) ? r.data.members : [],
      invites: Array.isArray(r.data?.invites) ? r.data.invites : [],
    }))
  },
  invite(propertyId: string, body: CreateInviteBody): Promise<CreateInviteResult> {
    return api.post<CreateInviteResult>(`/owner/properties/${propertyId}/team/invites`, body).then((r) => r.data)
  },
  revokeInvite(propertyId: string, inviteId: string): Promise<void> {
    return api.delete(`/owner/properties/${propertyId}/team/invites/${inviteId}`).then(() => undefined)
  },
  removeMember(propertyId: string, userId: string): Promise<void> {
    return api.delete(`/owner/properties/${propertyId}/team/members/${userId}`).then(() => undefined)
  },
}

// ── Joining a team (public /join page) ──────────────────────────────────────

export interface ServerUser {
  id: string
  name: string | null
  phone: string
  email: string
  globalRole: 'USER' | 'ADMIN' | 'SUPER_ADMIN' | 'SUPPORT'
}

export interface ServerTokens {
  accessToken: string
  refreshToken: string
}

export type VerifyOtpResult =
  | { needsRegistration: true; verificationToken: string }
  | { needsRegistration: false; user: ServerUser; tokens: ServerTokens }

export interface MePropertyRow {
  id: string
  name: string
  city: string | null
  status: string
  role: 'OWNER' | 'MANAGER' | 'STAFF'
  submissionRef: string | null
  isActive?: boolean
}

function toPartnerProperty(p: MePropertyRow): PartnerProperty {
  return {
    id: p.id,
    name: p.name,
    city: p.city ?? null,
    status: p.status,
    role: p.role,
    submissionRef: p.submissionRef ?? null,
  }
}

export const teamJoinApi = {
  sendOtp(phone: string): Promise<void> {
    return api.post('/auth/send-otp', { phone }).then(() => undefined)
  },
  verifyOtp(phone: string, otp: string): Promise<VerifyOtpResult> {
    return api.post<VerifyOtpResult>('/auth/verify-otp', { phone, otp }).then((r) => r.data)
  },
  /** New manager account for an invite (phone from the OTP token must match the invite). */
  register(body: { code: string; verificationToken: string; name: string; email: string; password: string }): Promise<{ user: ServerUser; tokens: ServerTokens }> {
    return api.post<{ user: ServerUser; tokens: ServerTokens }>('/auth/team-invite/register', body).then((r) => r.data)
  },
  /**
   * Attach the invite's role to the logged-in user (their phone must match).
   * `token` is passed when the session isn't in the auth store yet.
   */
  accept(code: string, token?: string): Promise<{ property: PartnerProperty | null }> {
    return api
      .post<{ property?: MePropertyRow | null }>(
        '/team/invites/accept',
        { code },
        token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
      )
      .then((r) => ({ property: r.data?.property ? toPartnerProperty(r.data.property) : null }))
  },
  myProperties(token?: string): Promise<PartnerProperty[]> {
    return api
      .get<MePropertyRow[]>('/me/properties', token ? { headers: { Authorization: `Bearer ${token}` } } : undefined)
      .then((r) => (Array.isArray(r.data) ? r.data : []).map(toPartnerProperty))
  },
}

/** Invite codes are 8 characters; people type them with spaces or lower case. */
export function normaliseInviteCode(value: string): string {
  return value.replace(/[\s-]/g, '').toUpperCase()
}
