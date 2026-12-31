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
