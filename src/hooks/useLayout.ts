import { useStored } from './useStored'

export type PanelSize = 'normal' | 'wide' | 'hidden'
export type EditorArea = 'input' | 'output'

export interface EditorView {
  wrap: boolean
  minimap: boolean
}

export interface Layout {
  panel: PanelSize
  /** Seções abertas (true) ou fechadas (false) pelo usuário, por "ferramenta:título". */
  groups: Record<string, boolean>
  editors: Record<EditorArea, EditorView>
}

const DEFAULT_LAYOUT: Layout = {
  panel: 'normal',
  groups: {},
  editors: { input: { wrap: false, minimap: false }, output: { wrap: false, minimap: false } },
}

function parseLayout(saved: unknown): Layout {
  const source = (typeof saved === 'object' && saved !== null ? saved : {}) as Partial<Layout>
  const readEditor = (area: EditorArea): EditorView => ({
    wrap: source.editors?.[area]?.wrap === true,
    minimap: source.editors?.[area]?.minimap === true,
  })
  return {
    panel: source.panel === 'wide' || source.panel === 'hidden' ? source.panel : 'normal',
    groups: typeof source.groups === 'object' && source.groups !== null ? source.groups : {},
    editors: { input: readEditor('input'), output: readEditor('output') },
  }
}

/** Como a tela está arrumada: tamanho do painel, seções abertas e opções dos editores. */
export function useLayout() {
  const [layout, setLayout] = useStored('sqlformater:layout:v1', parseLayout)
  return {
    layout,
    setPanel: (panel: PanelSize) => setLayout((current) => ({ ...current, panel })),
    setGroupOpen: (group: string, open: boolean) =>
      setLayout((current) => ({ ...current, groups: { ...current.groups, [group]: open } })),
    setEditorView: (area: EditorArea, changes: Partial<EditorView>) =>
      setLayout((current) => ({
        ...current,
        editors: { ...current.editors, [area]: { ...current.editors[area], ...changes } },
      })),
    resetLayout: () => setLayout(DEFAULT_LAYOUT),
  }
}
