import { DEFAULT_SETTINGS, type UpdateSettings } from '../../core/settings'
import { CheckField } from '../ui/CheckField'
import { NumberField } from '../ui/NumberField'
import { SelectField } from '../ui/SelectField'
import { TextField } from '../ui/TextField'
import {
  CONFLICT_OPTIONS,
  DECIMAL_OPTIONS,
  DELIMITER_OPTIONS,
  EMPTY_OPTIONS,
  HEADER_OPTIONS,
  KEYWORD_OPTIONS,
  SOURCE_OPTIONS,
  STYLE_OPTIONS,
  TRANSACTION_OPTIONS,
  VALUE_TYPE_OPTIONS,
} from './options'
import { SettingsGroup } from './SettingsGroup'

interface GroupProps {
  options: UpdateSettings
  onChange: (changes: Partial<UpdateSettings>) => void
}

/** Como o texto colado é interpretado. */
export function UpdateReadingGroup({ options, onChange }: GroupProps) {
  return (
    <SettingsGroup title="Leitura dos dados">
      <SelectField
        wide
        label="O que foi colado"
        options={SOURCE_OPTIONS}
        value={options.source}
        onChange={(source) => onChange({ source })}
      />
      {options.source === 'ncm' ? (
        <CheckField
          label="Tirar pontos do NCM"
          checked={!options.ncmDots}
          onChange={(checked) => onChange({ ncmDots: !checked })}
        />
      ) : (
        <ColumnFields options={options} onChange={onChange} />
      )}
    </SettingsGroup>
  )
}

function ColumnFields({ options, onChange }: GroupProps) {
  return (
    <>
      <NumberField
        label="Coluna do código"
        min={1}
        max={50}
        value={options.keyColumn}
        onChange={(keyColumn) => onChange({ keyColumn })}
      />
      <NumberField
        label="Coluna do valor"
        min={1}
        max={50}
        value={options.valueColumn}
        onChange={(valueColumn) => onChange({ valueColumn })}
      />
      <SelectField
        label="Separador"
        options={DELIMITER_OPTIONS}
        value={options.delimiter}
        onChange={(delimiter) => onChange({ delimiter })}
      />
      <SelectField
        label="Cabeçalho"
        options={HEADER_OPTIONS}
        value={options.header}
        onChange={(header) => onChange({ header })}
      />
      <SelectField
        label="Tipo do valor"
        options={VALUE_TYPE_OPTIONS}
        value={options.valueType}
        onChange={(valueType) => onChange({ valueType })}
      />
      <SelectField
        label="Valor vazio"
        options={EMPTY_OPTIONS}
        value={options.empty}
        onChange={(empty) => onChange({ empty })}
      />
      {options.valueType === 'number' && (
        <SelectField
          wide
          label="Separador decimal dos dados colados"
          options={DECIMAL_OPTIONS}
          value={options.decimal}
          onChange={(decimal) => onChange({ decimal })}
        />
      )}
    </>
  )
}

/** Tabela, campos e condições do UPDATE. */
export function UpdateTargetGroup({ options, onChange }: GroupProps) {
  const defaults = DEFAULT_SETTINGS.update
  return (
    <SettingsGroup title="Destino">
      <TextField
        wide
        label="Tabela"
        placeholder={defaults.table}
        value={options.table}
        onChange={(table) => onChange({ table })}
      />
      {options.source === 'ncm' ? (
        <TextField
          label="Campo do NCM"
          placeholder={defaults.ncmField}
          value={options.ncmField}
          onChange={(ncmField) => onChange({ ncmField })}
        />
      ) : (
        <TextField
          label="Campo do valor"
          placeholder="campo a atualizar"
          value={options.valueField}
          onChange={(valueField) => onChange({ valueField })}
        />
      )}
      <TextField
        label="Campo do código"
        placeholder={defaults.keyField}
        value={options.keyField}
        onChange={(keyField) => onChange({ keyField })}
      />
      <TextField
        wide
        label="Outros campos no SET"
        placeholder="d_alter = getdate()"
        value={options.extraSet}
        onChange={(extraSet) => onChange({ extraSet })}
      />
      <TextField
        wide
        label="Condição extra no WHERE"
        placeholder="c_filial = '01'"
        value={options.extraWhere}
        onChange={(extraWhere) => onChange({ extraWhere })}
      />
    </SettingsGroup>
  )
}

/** Estrutura e segurança do script gerado. */
export function UpdateScriptGroup({ options, onChange }: GroupProps) {
  return (
    <SettingsGroup title="Script">
      <SelectField
        wide
        label="Formato"
        options={STYLE_OPTIONS}
        value={options.style}
        onChange={(style) => onChange({ style })}
      />
      <SelectField
        wide
        label="Código repetido com valor diferente"
        options={CONFLICT_OPTIONS}
        value={options.conflict}
        onChange={(conflict) => onChange({ conflict })}
      />
      <SelectField
        wide
        label="Transação"
        options={TRANSACTION_OPTIONS}
        value={options.transaction}
        onChange={(transaction) => onChange({ transaction })}
      />
      <SelectField
        wide
        label="Palavras-chave"
        options={KEYWORD_OPTIONS}
        value={options.keywordCase}
        onChange={(keywordCase) => onChange({ keywordCase })}
      />
      <CheckField
        label="SELECT de conferência antes do UPDATE"
        checked={options.previewSelect}
        onChange={(previewSelect) => onChange({ previewSelect })}
      />
      <CheckField
        label="Terminar com ponto e vírgula"
        checked={options.semicolon}
        onChange={(semicolon) => onChange({ semicolon })}
      />
    </SettingsGroup>
  )
}
