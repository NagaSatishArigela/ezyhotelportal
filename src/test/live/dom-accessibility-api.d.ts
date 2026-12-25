// The package ships types, but its "exports" map hides them from moduleResolution "bundler".
declare module 'dom-accessibility-api' {
  export function computeAccessibleName(el: Element): string
}
