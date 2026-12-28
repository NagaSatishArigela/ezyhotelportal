/**
 * One-tap demo sign-ins for the demo and staging portal, so the team can try
 * every role without typing. They exist only in a build made with
 * VITE_DEMO_LOGINS=true and VITE_DEMO_PASSWORD set (the password the server's
 * `npm run seed:demo` gave every demo account). A production build sets
 * neither, so it carries no demo e-mail or password.
 *
 * Never build the production portal with these set: the repos are public and
 * anyone could read the password from the bundle.
 */
export interface DemoLogin {
  key: string
  role: string
  what: string
  email: string
}

export const DEMO_LOGINS: readonly DemoLogin[] = [
  { key: 'owner', role: 'Hotel owner', what: 'Live hotel: prices, bookings, payouts, team', email: 'owner@ezyhotels.com' },
  { key: 'manager', role: 'Manager', what: 'Front desk board, check-ins, walk-ins, rooms', email: 'manager@ezyhotels.com' },
  { key: 'staff', role: 'Front desk staff', what: 'Check-ins and walk-ins only', email: 'frontdesk@ezyhotels.com' },
  { key: 'applicant', role: 'New hotel owner', what: 'Application sent back with changes to make', email: 'newhotel@ezyhotels.com' },
  { key: 'admin', role: 'Admin', what: 'Review new hotels, bookings, disputes', email: 'admin@ezyhotels.com' },
  { key: 'support', role: 'Support', what: 'Tickets from hotels and guests', email: 'support@ezyhotels.com' },
  { key: 'superadmin', role: 'Super admin', what: 'Commission, festival dates, settings, everything', email: 'superadmin@ezyhotels.com' },
]

type Env = { VITE_DEMO_LOGINS?: string; VITE_DEMO_PASSWORD?: string }

/** The demo password, or '' when demo sign-ins are off for this build. */
export function demoPassword(env: Env = import.meta.env as Env): string {
  if ((env.VITE_DEMO_LOGINS ?? '').trim().toLowerCase() !== 'true') return ''
  return (env.VITE_DEMO_PASSWORD ?? '').trim()
}

export function demoLoginsEnabled(env: Env = import.meta.env as Env): boolean {
  return demoPassword(env).length > 0
}
