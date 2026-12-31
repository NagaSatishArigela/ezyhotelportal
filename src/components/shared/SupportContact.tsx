/**
 * How to reach EzyHotels. The numbers come from the build settings
 * (VITE_SUPPORT_PHONE, VITE_SUPPORT_EMAIL), so the portal never shows a
 * number nobody answers. With neither set, the sentence ends without one.
 */
const phone = (import.meta.env.VITE_SUPPORT_PHONE ?? '').trim()
const email = (import.meta.env.VITE_SUPPORT_EMAIL ?? '').trim()

/** " at +91 … or partners@…" after a sentence like "Contact the EzyHotels onboarding team". */
export function SupportContact() {
  if (!phone && !email) return null
  const tel = phone ? <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className="font-semibold text-primary-600 hover:underline">{phone}</a> : null
  const mail = email ? <a href={`mailto:${email}`} className="font-semibold text-primary-600 hover:underline">{email}</a> : null
  return (
    <>
      {' at '}
      {tel}
      {tel && mail ? ' or ' : null}
      {mail}
    </>
  )
}
