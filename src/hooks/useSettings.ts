import { useEffect, useState } from 'react'
import { DEFAULT_SETTINGS, mergeSettings, type Settings, type SettingsSection } from '../core/settings'
import type { Mode } from '../core/types'
import { readStorage, writeStorage } from '../utils/storage'

const STORAGE_KEY = 'sqlformater:settings:v2'

export type UpdateSection = <S extends SettingsSection>(section: S, changes: Partial<Settings[S]>) => void

/** Parâmetros do sistema, lembrados entre visitas. */
export function useSettings() {
  const [settings, setSettings] = useState(() => mergeSettings(readStorage(STORAGE_KEY)))

  useEffect(() => writeStorage(STORAGE_KEY, settings), [settings])

  const setMode = (mode: Mode) => setSettings((current) => ({ ...current, mode }))

  const updateSection: UpdateSection = (section, changes) =>
    setSettings((current) => ({ ...current, [section]: { ...current[section], ...changes } }))

  /** Volta os parâmetros visíveis ao padrão, sem mexer nos do outro modo. */
  const resetSettings = () =>
    setSettings((current) => ({
      ...current,
      codes: DEFAULT_SETTINGS.codes,
      database: DEFAULT_SETTINGS.database,
      naming: DEFAULT_SETTINGS.naming,
      [current.mode]: DEFAULT_SETTINGS[current.mode],
    }))

  return { settings, setMode, updateSection, resetSettings }
}
