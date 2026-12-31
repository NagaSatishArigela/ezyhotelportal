import { useCallback } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { queryClient } from '@/lib/queryClient'
import { useAuthStore } from '@/store/auth.store'

/** One sign-out for every role: end the session, forget cached data, say so on the login page. */
export function useSignOut() {
  const navigate = useNavigate()
  return useCallback(() => {
    useAuthStore.getState().logout()
    queryClient.clear()
    void navigate({ to: '/login', search: { reason: 'signed-out' } })
  }, [navigate])
}
