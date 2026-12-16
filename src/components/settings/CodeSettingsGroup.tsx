import type { CodeSettings } from '../../core/settings'
import { CheckField } from '../ui/CheckField'
import { NumberField } from '../ui/NumberField'
import { SelectField } from '../ui/SelectField'
import { ZERO_OPTIONS } from './options'
import { SettingsGroup } from './SettingsGroup'

interface CodeSettingsGroupProps {
  codes: CodeSettings
  onChange: (changes: Partial<CodeSettings>) => void
}

/** Tratamento dos códigos, comum aos dois modos. */
export function CodeSettingsGroup({ codes, onChange }: CodeSettingsGroupProps) {
  return (
    <SettingsGroup title="Códigos">
      <SelectField
        label="Zeros à esquerda"
        options={ZERO_OPTIONS}
        value={codes.zeros}
        onChange={(zeros) => onChange({ zeros })}
      />
      <NumberField
        label="Tamanho do código"
        max={50}
        value={codes.size}
        onChange={(size) => onChange({ size })}
      />
      <CheckField
        label="Colocar aspas simples"
        checked={codes.quote}
        onChange={(quote) => onChange({ quote })}
      />
      <CheckField
        label="Remover duplicados"
        checked={codes.dedupe}
        onChange={(dedupe) => onChange({ dedupe })}
      />
    </SettingsGroup>
  )
}
