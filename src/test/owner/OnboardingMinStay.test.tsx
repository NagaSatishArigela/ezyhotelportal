import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Step2RoomsPricing } from '@/pages/owner/onboarding/OnboardingScreens'
import { useOnboardingStore } from '@/store/onboarding.store'
import { renderWithQuery } from './render'

vi.mock('@/lib/portal-api', () => ({
  uploadFile: vi.fn(), saveOnboardingStep: vi.fn(), createPropertyDraft: vi.fn(),
  submitOnboarding: vi.fn(), verifyIFSC: vi.fn(), pennyDrop: vi.fn(), verifyPincode: vi.fn(),
}))

beforeEach(() => {
  useOnboardingStore.getState().reset()
})

describe('Onboarding — minimum stay', () => {
  it('offers only 1, 2 or 3 hours, defaulting to 3', () => {
    renderWithQuery(<Step2RoomsPricing />)
    const select = screen.getByLabelText('Minimum stay') as HTMLSelectElement
    expect(Array.from(select.options).map((o) => o.value)).toEqual(['1', '2', '3'])
    expect(select.value).toBe('3')
  })

  it('shows a legacy 5-hour draft as 3 hours instead of clamping it silently on save', () => {
    useOnboardingStore.getState().saveStepData(2, { bookingPolicy: 'hourly', minBookingHours: 5 })
    renderWithQuery(<Step2RoomsPricing />)
    expect((screen.getByLabelText('Minimum stay') as HTMLSelectElement).value).toBe('3')
  })
})
