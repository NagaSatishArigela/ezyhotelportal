import type { DemoLogin } from '@/lib/demo-logins'

/** Shown only when the server is a staging server: one button per role signs in as that role. */
export function DemoLogins({ logins, onPick, disabled }: { logins: DemoLogin[]; onPick: (login: DemoLogin) => void; disabled?: boolean }) {
  return (
    <section
      aria-labelledby="demo-logins-heading"
      className="mt-6 rounded-[14px] border border-dashed border-primary-200 bg-primary-50/60 p-4"
      data-testid="demo-logins"
    >
      <h2 id="demo-logins-heading" className="text-sm font-bold text-navy-900">Try the portal as</h2>
      <p className="mt-0.5 text-xs text-navy-600">Staging only. Tap a role to sign in with its demo account.</p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {logins.map((d) => (
          <li key={d.key}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPick(d)}
              data-testid={`demo-login-${d.key}`}
              className="w-full rounded-[10px] border border-navy-100 bg-white px-3 py-2 text-left transition hover:border-primary-400 hover:bg-primary-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600 disabled:opacity-60"
            >
              <span className="block text-sm font-semibold text-navy-900">{d.role}</span>
              <span className="block text-xs text-navy-600">{d.what}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
