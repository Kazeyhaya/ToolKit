import { DEFAULT_SETTINGS, type FormatSettings } from '../../core/settings'
import { CheckField } from '../ui/CheckField'
import { NumberField } from '../ui/NumberField'
import { SelectField } from '../ui/SelectField'
import { INDENT_STYLE_OPTIONS, LOGICAL_OPERATOR_OPTIONS, TEXT_CASE_OPTIONS } from './options'
import { SettingsGroup } from './SettingsGroup'

interface FormatSettingsGroupProps {
  title?: string
  note?: string
  defaultOpen?: boolean
  options: FormatSettings
  onChange: (changes: Partial<FormatSettings>) => void
}

/** Aparência do SQL em "Formatar SQL" e "SQL e Excel". */
export function FormatSettingsGroup({
  title = 'Formatação',
  note,
  defaultOpen,
  options,
  onChange,
}: FormatSettingsGroupProps) {
  return (
    <SettingsGroup
      title={title}
      note={note}
      defaultOpen={defaultOpen}
      values={options}
      defaults={DEFAULT_SETTINGS.format}
      fields={['keywordCase', 'functionCase', 'indentStyle', 'logicalOperator', 'indent', 'useTabs', 'linesBetween', 'expressionWidth']}
      onChange={onChange}
    >
      <SelectField
        label="Palavras-chave"
        options={TEXT_CASE_OPTIONS}
        value={options.keywordCase}
        onChange={(keywordCase) => onChange({ keywordCase })}
      />
      <SelectField
        label="Funções"
        options={TEXT_CASE_OPTIONS}
        value={options.functionCase}
        onChange={(functionCase) => onChange({ functionCase })}
      />
      <SelectField
        wide
        label="Estilo"
        options={INDENT_STYLE_OPTIONS}
        value={options.indentStyle}
        onChange={(indentStyle) => onChange({ indentStyle })}
      />
      <SelectField
        wide
        label="Posição do AND e do OR"
        options={LOGICAL_OPERATOR_OPTIONS}
        value={options.logicalOperator}
        onChange={(logicalOperator) => onChange({ logicalOperator })}
      />
      <NumberField
        label="Recuo em espaços"
        disabled={options.useTabs}
        min={1}
        max={8}
        value={options.indent}
        onChange={(indent) => onChange({ indent })}
      />
      <NumberField
        label="Linhas entre comandos"
        max={5}
        value={options.linesBetween}
        onChange={(linesBetween) => onChange({ linesBetween })}
      />
      <CheckField
        label="Usar Tab no recuo"
        checked={options.useTabs}
        onChange={(useTabs) => onChange({ useTabs })}
      />
      <NumberField
        wide
        label="Largura dos parênteses em uma linha"
        hint="Conteúdo maior que isto é quebrado em várias linhas."
        min={1}
        max={200}
        value={options.expressionWidth}
        onChange={(expressionWidth) => onChange({ expressionWidth })}
      />
    </SettingsGroup>
  )
}
