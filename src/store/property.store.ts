import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { PartnerProperty } from '@/types'

interface PropertyState {
  properties: PartnerProperty[]
  activePropertyId: string | null
  setProperties: (list: PartnerProperty[]) => void
  setActive: (id: string) => void
  reset: () => void
}

/** Live properties first, then the rest, keeping server order inside each group. */
export function pickDefaultProperty(list: PartnerProperty[]): PartnerProperty | null {
  return list.find((p) => p.status === 'approved') ?? list[0] ?? null
}

export const usePropertyStore = create<PropertyState>()(
  persist(
    (set, get) => ({
      properties: [],
      activePropertyId: null,

      setProperties: (list) => {
        const current = get().activePropertyId
        const stillValid = !!current && list.some((p) => p.id === current)
        set({
          properties: list,
          activePropertyId: stillValid ? current : pickDefaultProperty(list)?.id ?? null,
        })
      },

      setActive: (id) => {
        if (!get().properties.some((p) => p.id === id)) return
        set({ activePropertyId: id })
      },

      reset: () => set({ properties: [], activePropertyId: null }),
    }),
    {
      name: 'ezy-partner-properties',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ properties: s.properties, activePropertyId: s.activePropertyId }),
    },
  ),
)

export const selectActiveProperty = (s: PropertyState): PartnerProperty | null =>
  s.properties.find((p) => p.id === s.activePropertyId) ?? null
