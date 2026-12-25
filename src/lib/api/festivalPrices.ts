import { api } from '../api'

export type FestivalMode = 'percent' | 'fixed'

export interface RoomPrices {
  hourlyRatePaise: number | null
  fulldayRatePaise: number | null
}

/** One festival price (server price rule). Dates are IST, YYYY-MM-DD, both included. */
export interface FestivalRule {
  id: string
  name: string
  roomTypeId: string | null
  roomTypeName: string | null
  startsOn: string
  endsOn: string
  mode: FestivalMode
  percent: number | null
  hourlyRatePaise: number | null
  fulldayRatePaise: number | null
  isActive: boolean
  presetKey: string | null
  prices: Array<{ roomTypeId: string; name: string; normal: RoomPrices; festival: RoomPrices }>
}

export interface FestivalPreset {
  key: string
  name: string
  startsOn: string
  endsOn: string
  ruleId: string | null
  enabled: boolean
}

export interface FestivalPricesView {
  today: string
  /** Super admin's limit: no festival price goes more than this above normal. */
  maxRaisePct: number
  /** Super admin's ready-made increases, smallest first. */
  presetPercents: number[]
  /** What a ready-made festival switches on at: the smallest increase. */
  defaultPresetPercent: number | null
  rules: FestivalRule[]
  presets: FestivalPreset[]
  roomTypes: Array<{ id: string; name: string } & RoomPrices>
}

export interface FestivalRuleInput {
  name: string
  roomTypeId: string | null
  startsOn: string
  endsOn: string
  mode: FestivalMode
  percent?: number | null
  hourlyRatePaise?: number | null
  fulldayRatePaise?: number | null
  isActive?: boolean
}

const base = (propertyId: string) => `/owner/properties/${propertyId}/price-rules`

/** /owner/properties/:id/price-rules — owner changes, manager can view. */
export const festivalPricesApi = {
  list(propertyId: string): Promise<FestivalPricesView> {
    return api.get<FestivalPricesView>(base(propertyId)).then((r) => r.data)
  },
  create(propertyId: string, body: FestivalRuleInput): Promise<FestivalRule> {
    return api.post<FestivalRule>(base(propertyId), body).then((r) => r.data)
  },
  update(propertyId: string, ruleId: string, body: Partial<FestivalRuleInput>): Promise<FestivalRule> {
    return api.patch<FestivalRule>(`${base(propertyId)}/${ruleId}`, body).then((r) => r.data)
  },
  remove(propertyId: string, ruleId: string): Promise<void> {
    return api.delete(`${base(propertyId)}/${ruleId}`).then(() => undefined)
  },
  enablePreset(propertyId: string, key: string, percent?: number): Promise<FestivalRule> {
    return api.put<FestivalRule>(`${base(propertyId)}/presets/${key}`, percent === undefined ? {} : { percent }).then((r) => r.data)
  },
  disablePreset(propertyId: string, key: string): Promise<void> {
    return api.delete(`${base(propertyId)}/presets/${key}`).then(() => undefined)
  },
}
