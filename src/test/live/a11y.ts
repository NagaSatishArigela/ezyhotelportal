import { computeAccessibleName } from 'dom-accessibility-api'

/** Basic checks: every form control and button has an accessible name, every image has alt text. */
export function a11yProblems(root: ParentNode = document.body): string[] {
  const out: string[] = []
  const describe = (el: Element) => {
    const id = el.id ? `#${el.id}` : ''
    const cls = (el.getAttribute('class') ?? '').split(' ').slice(0, 2).join('.')
    const box = el.parentElement?.parentElement ?? el.parentElement
    const near = (box?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)
    const attrs = ['type', 'placeholder', 'name'].map((a) => el.getAttribute(a) ? `${a}=${el.getAttribute(a)}` : '').filter(Boolean).join(' ')
    return `<${el.tagName.toLowerCase()}${id}${cls ? '.' + cls : ''} ${attrs}> near "${near}"`
  }
  root.querySelectorAll('input, select, textarea').forEach((el) => {
    const input = el as HTMLInputElement
    if (input.type === 'hidden' || input.closest('[aria-hidden="true"]')) return
    if (!computeAccessibleName(el).trim()) out.push(`unlabelled control ${describe(el)}`)
  })
  root.querySelectorAll('button, [role="button"], a[href]').forEach((el) => {
    if (el.closest('[aria-hidden="true"]')) return
    if (!computeAccessibleName(el).trim()) out.push(`unnamed ${el.tagName.toLowerCase()} ${describe(el)}`)
  })
  root.querySelectorAll('img').forEach((el) => {
    if (!el.hasAttribute('alt')) out.push(`img without alt ${describe(el)}`)
  })
  return [...new Set(out)]
}
