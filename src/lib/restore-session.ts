import { useAuthStore } from '@/store/auth.store'
import { refreshSession } from './refresh-session'

/**
 * After a reload, the tab still holds its renewal key but no access token.
 * Renew once before the first page shows, so guards see a signed-in person.
 * If renewal fails, the person signs in again as before.
 */
export async function restoreSession(timeoutMs = 10_000): Promise<void> {
  const { refreshToken, user, isAuthenticated } = useAuthStore.getState()
  if (isAuthenticated || !refreshToken || !user) return
  try {
    await Promise.race([
      refreshSession(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Session restore timed out')), timeoutMs)),
    ])
    const state = useAuthStore.getState()
    if (state.token && state.user?.id === user.id) useAuthStore.setState({ isAuthenticated: true })
  } catch {
    // A refused key was already cleared by refreshSession; anything else
    // (offline, timeout) keeps the key so the next reload can try again.
    const state = useAuthStore.getState()
    if (!state.isAuthenticated) useAuthStore.setState({ token: null })
  }
}
