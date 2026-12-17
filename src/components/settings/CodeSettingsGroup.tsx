import { DEFAULT_SETTINGS, type CodeSettings } from '../../core/settings'
import { formatCode } from '../../core/sql'
import { CheckField } from '../ui/CheckField'
import { NumberField } from '../ui/NumberField'
import { SelectField } from '../ui/SelectField'
import { ZERO_OPTIONS } from './options'
import { SettingsGroup } from './SettingsGroup'

interface CodeSettingsGroupProps {
  codes: CodeSettings
  /** Na comparação, aspas e duplicados não se aplicam. */
  isComparing?: boolean
  onChange: (changes: Partial<CodeSettings>) => void
}

/** Tratamento dos códigos, comum aos modos que leem códigos. */
export function CodeSettingsGroup({ codes, isComparing, onChange }: CodeSettingsGroupProps) {
  const isAdding = codes.zeros === 'add'
  const sample = formatCode('987', codes)
  return (
    <SettingsGroup
      title="Códigos"
      values={codes}
      defaults={DEFAULT_SETTINGS.codes}
      fields={['zeros', 'addedZeros', 'size', 'quote', 'dedupe']}
      onChange={onChange}
    >
      <SelectField
        label="Zeros à esquerda"
        hint={sample === '987' ? undefined : `987 vira ${sample}.`}
        options={isComparing ? ZERO_OPTIONS.filter(({ value }) => value !== 'add') : ZERO_OPTIONS}
        value={codes.zeros}
        onChange={(zeros) => onChange({ zeros })}
      />
      {isAdding && (
        <NumberField
          label="Quantos zeros"
          hint="Sempre a mesma quantidade."
          min={1}
          max={50}
          value={codes.addedZeros}
          onChange={(addedZeros) => onChange({ addedZeros })}
        />
      )}
      <NumberField
        label="Dígitos do código"
        hint={`Acima disto é inválido${isAdding ? ', sem contar os zeros' : ''}. 0 = sem limite.`}
        max={50}
        value={codes.size}
        onChange={(size) => onChange({ size })}
      />
      {!isComparing && (
        <>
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
        </>
      )}
    </SettingsGroup>
  )
}
