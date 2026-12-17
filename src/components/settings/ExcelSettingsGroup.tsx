import { DEFAULT_SETTINGS, type ExcelSettings } from '../../core/settings'
import { NumberField } from '../ui/NumberField'
import { SelectField, type SelectOption } from '../ui/SelectField'
import { SettingsGroup } from './SettingsGroup'

const LANGUAGE_OPTIONS: SelectOption<ExcelSettings['language']>[] = [
  { value: 'en', label: 'Inglês (TEXT, VALUE)' },
  { value: 'pt', label: 'Português (TEXTO, VALOR)' },
]
const SEPARATOR_OPTIONS: SelectOption<ExcelSettings['separator']>[] = [
  { value: 'semicolon', label: 'Ponto e vírgula' },
  { value: 'comma', label: 'Vírgula' },
]
const APOSTROPHE_OPTIONS: SelectOption<ExcelSettings['apostrophe']>[] = [
  { value: 'keep', label: "Manter, como em d'água" },
  { value: 'remove', label: 'Remover' },
]

interface ExcelSettingsGroupProps {
  options: ExcelSettings
  onChange: (changes: Partial<ExcelSettings>) => void
}

/** Como a fórmula é escrita, para o Excel de quem vai usá-la. */
export function ExcelSettingsGroup({ options, onChange }: ExcelSettingsGroupProps) {
  return (
    <SettingsGroup
      title="Fórmula"
      values={options}
      defaults={DEFAULT_SETTINGS.excel}
      fields={['language', 'separator', 'row', 'productDigits', 'apostrophe']}
      onChange={onChange}
      note="Se o Excel mostrar #NOME?, troque o idioma das funções. Se ele recusar a fórmula, troque o separador. Estes campos valem para a fórmula gerada; em uma fórmula colada, o idioma e o separador são reconhecidos sozinhos."
    >
      <SelectField
        wide
        label="Idioma das funções"
        options={LANGUAGE_OPTIONS}
        value={options.language}
        onChange={(language) => onChange({ language })}
      />
      <SelectField
        label="Separador"
        options={SEPARATOR_OPTIONS}
        value={options.separator}
        onChange={(separator) => onChange({ separator })}
      />
      <NumberField
        label="Linha da planilha"
        min={1}
        max={1048576}
        value={options.row}
        onChange={(row) => onChange({ row })}
      />
      <NumberField
        wide
        label="Dígitos do código do produto"
        hint="Completa com zeros à esquerda: 389 vira 00389. Use 0 para não completar."
        max={60}
        value={options.productDigits}
        onChange={(productDigits) => onChange({ productDigits })}
      />
      <SelectField
        wide
        label="Apóstrofo nos textos"
        options={APOSTROPHE_OPTIONS}
        value={options.apostrophe}
        onChange={(apostrophe) => onChange({ apostrophe })}
      />
    </SettingsGroup>
  )
}
