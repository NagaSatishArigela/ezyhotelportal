/** Initials for the avatar: first letters of the first two words of a name. */
export function accountInitials(name?: string, fallback = '?'): string {
  const letters = (name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
  return letters || fallback
}

/** A hotel's own name, or null while the owner hasn't named it yet (the server or the portal may send a placeholder). */
export function hotelName(name: string | null | undefined): string | null {
  const trimmed = name?.trim()
  return trimmed && trimmed !== 'Untitled property' ? trimmed : null
}
