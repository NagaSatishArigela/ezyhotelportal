/** The API's base address with no trailing slash, so `${apiBaseUrl()}/auth/...` never doubles it. */
export function apiBaseUrl(raw: string | undefined = import.meta.env.VITE_API_URL): string {
  const base = (raw ?? '').trim() || '/api'
  return base.replace(/\/+$/, '') || '/api'
}
