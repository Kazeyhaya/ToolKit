import { describe, expect, it } from 'vitest'
import { findPreset, isPresetActive, parsePresets, removePreset, savePreset } from './presets'
import { DEFAULT_SETTINGS } from './settings'

const update = { ...DEFAULT_SETTINGS.update, table: 'a_cliente', valueField: 'c_nome', extraWhere: "c_filial = '01'" }

describe('Presets do UPDATE', () => {
  it('salva, encontra, substitui pelo nome e exclui', () => {
    const first = savePreset([], ' Nome do cliente ', update)
    expect(findPreset(first, 'nome do CLIENTE')?.values).toMatchObject({ table: 'a_cliente', valueType: 'text' })
    expect(isPresetActive(first[0], update)).toBe(true)

    const second = savePreset(first, 'nome do cliente', { ...update, table: 'outra' })
    expect(second).toHaveLength(1)
    expect(isPresetActive(second[0], update)).toBe(false)
    expect(removePreset(second, second[0].name)).toEqual([])
  })

  it('sobrevive a dados salvos corrompidos', () => {
    expect(parsePresets('lixo')).toEqual([])
    expect(parsePresets([null, { name: '' }, { name: 'x', values: { table: 5, keyField: 'k' } }])).toMatchObject([
      { name: 'x', values: { table: 'a_produt', keyField: 'k' } },
    ])
  })
})
