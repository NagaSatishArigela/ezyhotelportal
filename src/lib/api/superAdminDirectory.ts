import { isAxiosError } from 'axios'
import { api } from '@/lib/api'

/** Super admin directory: users, owners and hotels lists. */

export type UserType = 'owners' | 'hotel_staff' | 'guests' | 'platform'
export type AccountStatus = 'active' | 'suspended' | 'deleted'
export type PlatformRole = 'USER' | 'ADMIN' | 'SUPPORT' | 'SUPER_ADMIN'
export type DirectorySort = 'newest' | 'oldest' | 'name'
export type HotelGroup = 'live' | 'review' | 'changes' | 'drafts' | 'suspended' | 'rejected'

export interface UserHotel {
  propertyId: string
  propertyName: string
  city: string | null
  propertyStatus: string
  role: string
}

export interface DirectoryUser {
  id: string
  name: string | null
  /** Null for a guest who signed up on the website with a mobile number only. */
  email: string | null
  phone: string
  globalRole: PlatformRole | string
  status: AccountStatus | string
  createdAt?: string
  propertyRoles: { propertyId: string; role: string }[]
  /** Newer servers: hotels with names, owned rows included. */
  hotels?: UserHotel[]
  lastActiveAt?: string | null
}

export interface DirectoryOwner {
  id: string
  name: string | null
  email: string
  phone: string
  status: AccountStatus | string
  createdAt: string
  lastActiveAt: string | null
  hotels: { id: string; name: string; city: string | null; status: string }[]
  liveHotels: number
}

export interface DirectoryHotel {
  id: string
  name: string
  city: string | null
  state?: string | null
  status: string
  ownerId: string
  owner?: { name: string | null; email: string; phone?: string }
  /** The hotel's own commission rate; null = the platform rate. */
  commissionPct?: number | null
  gstRegistered?: boolean
  createdAt?: string
  submittedAt?: string | null
}

export interface DirectoryPage<T, C extends string> {
  items: T[]
  total: number
  page?: number
  limit?: number
  /** Newer servers: a count for every tab, following the search. */
  counts?: Partial<Record<C, number>>
  /** An older server refused the new filters: this is the plain search result. */
  legacy?: boolean
}

export type UserCounts = 'all' | UserType | 'suspended' | 'deleted'
export type OwnerCounts = 'all' | 'active' | 'suspended'
export type HotelCounts = 'all' | HotelGroup

interface ListParams {
  q?: string
  page: number
  limit: number
  sort?: DirectorySort
}

export const PAGE_SIZE = 20

function clean<T extends object>(params: T): Partial<T> {
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== '')) as Partial<T>
}

/**
 * An older server rejects the tab and sort filters (400). Then ask again with
 * the plain search it knows, so the list still loads while the servers catch up.
 */
async function list<T, C extends string>(path: string, params: ListParams & object): Promise<DirectoryPage<T, C>> {
  try {
    return (await api.get<DirectoryPage<T, C>>(path, { params: clean(params) })).data
  } catch (e) {
    if (!isAxiosError(e) || e.response?.status !== 400) throw e
    const { q, page, limit } = params
    const data = (await api.get<DirectoryPage<T, C>>(path, { params: clean({ q, page, limit }) })).data
    return { ...data, counts: undefined, legacy: true }
  }
}

export const directoryApi = {
  users: (params: ListParams & { type?: UserType; status?: AccountStatus }) =>
    list<DirectoryUser, UserCounts>('/super-admin/users', params),
  owners: (params: ListParams & { status?: AccountStatus }) =>
    list<DirectoryOwner, OwnerCounts>('/super-admin/owners', params),
  hotels: (params: ListParams & { group?: HotelGroup }) =>
    list<DirectoryHotel, HotelCounts>('/super-admin/properties', params),
  updateUser: (id: string, body: { globalRole?: PlatformRole; status?: AccountStatus }) =>
    api.patch('/super-admin/users/' + id, body),
  setHotelSuspended: (id: string, suspended: boolean) =>
    api.patch('/super-admin/properties/' + id + '/status', { suspended }),
}

/** The one query key prefix every directory list and editor shares. */
export const DIRECTORY_KEY = 'platform-directory'
