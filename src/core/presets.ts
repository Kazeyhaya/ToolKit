import { DEFAULT_SETTINGS, type UpdateSettings } from './settings'

/** Presets do UPDATE: destino e tipo do valor guardados com um nome. */

const PRESET_FIELDS = [
  'source',
  'table',
  'valueField',
  'ncmField',
  'keyField',
  'extraSet',
  'extraWhere',
  'valueType',
] as const satisfies readonly (keyof UpdateSettings)[]

export type PresetValues = Pick<UpdateSettings, (typeof PRESET_FIELDS)[number]>

export interface Preset {
  name: string
  values: PresetValues
}

export function pickPresetValues(settings: UpdateSettings): PresetValues {
  return Object.fromEntries(PRESET_FIELDS.map((field) => [field, settings[field]])) as unknown as PresetValues
}

const sameName = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { sensitivity: 'accent' }) === 0

export const findPreset = (presets: Preset[], name: string) =>
  presets.find((preset) => sameName(preset.name, name.trim()))

/** Acrescenta o preset ou substitui o que tem o mesmo nome. A lista fica em ordem alfabética. */
export function savePreset(presets: Preset[], name: string, settings: UpdateSettings): Preset[] {
  const preset = { name: name.trim(), values: pickPresetValues(settings) }
  const others = presets.filter((item) => !sameName(item.name, preset.name))
  return [...others, preset].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}

export const removePreset = (presets: Preset[], name: string) =>
  presets.filter((preset) => preset.name !== name)

/** O preset corresponde ao que está nos campos agora? */
export const isPresetActive = ({ values }: Preset, settings: UpdateSettings) =>
  PRESET_FIELDS.every((field) => values[field] === settings[field])

/** Lê os presets salvos. O que estiver corrompido é descartado ou completado com o padrão. */
export function parsePresets(saved: unknown): Preset[] {
  if (!Array.isArray(saved)) return []
  return saved.flatMap((item: Partial<Preset> | null) => {
    if (typeof item?.name !== 'string' || !item.name.trim() || typeof item.values !== 'object') return []
    const source = item.values as Partial<Record<keyof UpdateSettings, unknown>> | null
    const texts = Object.fromEntries(
      PRESET_FIELDS.filter((field) => typeof source?.[field] === 'string').map((field) => [field, source?.[field]]),
    )
    return [{ name: item.name, values: pickPresetValues({ ...DEFAULT_SETTINGS.update, ...texts }) }]
  })
}
