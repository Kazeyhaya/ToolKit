import { DEFAULT_SETTINGS, type CompareSettings } from '../../core/settings'
import { SelectField } from '../ui/SelectField'
import { CODE_TYPE_OPTIONS, COMPARE_FORMAT_OPTIONS, ORDER_OPTIONS } from './options'
import { SettingsGroup } from './SettingsGroup'

interface CompareSettingsGroupProps {
  options: CompareSettings
  onChange: (changes: Partial<CompareSettings>) => void
}

/** Leitura das listas e formato dos resultados da aba "Comparar listas". */
export function CompareSettingsGroup({ options, onChange }: CompareSettingsGroupProps) {
  return (
    <SettingsGroup
      title="Comparação"
      values={options}
      defaults={DEFAULT_SETTINGS.compare}
      fields={['format', 'codeType', 'order']}
      onChange={onChange}
    >
      <SelectField
        wide
        label="Formato do resultado"
        options={COMPARE_FORMAT_OPTIONS}
        value={options.format}
        onChange={(format) => onChange({ format })}
      />
      <SelectField
        label="Tipo do código"
        options={CODE_TYPE_OPTIONS}
        value={options.codeType}
        onChange={(codeType) => onChange({ codeType })}
      />
      <SelectField
        label="Ordem"
        options={ORDER_OPTIONS}
        value={options.order}
        onChange={(order) => onChange({ order })}
      />
    </SettingsGroup>
  )
}
