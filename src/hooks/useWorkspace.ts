import {
  mergeWorkspace,
  migrateV2,
  type Settings,
  type SettingsSection,
  type Workspace,
} from '../core/settings'
import type { Mode } from '../core/types'
import { readStorage } from '../utils/storage'
import { useStored } from './useStored'

// O prefixo é o nome antigo do site. Trocá-lo apagaria o que cada pessoa já salvou no navegador.
const STORAGE_KEY = 'sqlformater:settings:v3'
const OLD_STORAGE_KEY = 'sqlformater:settings:v2'

function parseWorkspace(saved: unknown): Workspace {
  if (saved) return mergeWorkspace(saved)
  const old = readStorage(OLD_STORAGE_KEY)
  return old ? migrateV2(old) : mergeWorkspace(null)
}

export type UpdateSection = <S extends SettingsSection>(section: S, changes: Partial<Settings[S]>) => void

/** A ferramenta aberta e os parâmetros de cada uma, lembrados entre visitas. */
export function useWorkspace() {
  const [workspace, setWorkspace] = useStored(STORAGE_KEY, parseWorkspace)
  const settings = workspace.tools[workspace.mode]

  const setMode = (mode: Mode) => setWorkspace((current) => ({ ...current, mode }))

  const updateSection: UpdateSection = (section, changes) =>
    setWorkspace((current) => {
      const tool = current.tools[current.mode]
      const updated = { ...tool, [section]: { ...tool[section], ...changes } }
      return { ...current, tools: { ...current.tools, [current.mode]: updated } }
    })

  /** Volta todas as ferramentas ao padrão, sem sair da atual. */
  const resetAll = () => setWorkspace((current) => ({ ...mergeWorkspace(null), mode: current.mode }))

  return { settings, setMode, updateSection, resetAll }
}
