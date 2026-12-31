// Versão do app mostrada na interface. No desktop (Electron) vem do próprio
// aplicativo instalado, via preload; na web, do número do build.
declare const __APP_VERSION__: string

declare global {
  interface Window {
    toolkit?: { version?: string }
  }
}

export const APP_VERSION: string = (typeof window !== 'undefined' && window.toolkit?.version) || __APP_VERSION__

/** No desktop (Electron) a versão vem do app instalado; na web, do build. */
export const IS_DESKTOP: boolean = typeof window !== 'undefined' && !!window.toolkit?.version
